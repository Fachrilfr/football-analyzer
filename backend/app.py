import json
import logging
import os
import re
import secrets
import shutil
import sqlite3
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing, contextmanager
from functools import lru_cache
from pathlib import Path
from threading import Event, Lock
from time import monotonic
from uuid import uuid4

from flask import (Flask, abort, flash, get_flashed_messages, redirect, render_template, request,
                   send_from_directory, session, url_for)
from werkzeug.security import check_password_hash, generate_password_hash
from werkzeug.serving import make_server

ROOT = Path(__file__).resolve().parents[1]
FRONTEND = ROOT / 'frontend'
DATA = Path(os.environ.get('FOOTBALL_DATA', ROOT / 'instance')).resolve()
DATA.mkdir(parents=True, exist_ok=True)
keyfile = DATA / 'session.key'
if not keyfile.exists():
    keyfile.write_bytes(secrets.token_bytes(32))
app = Flask(__name__, template_folder=str(FRONTEND), static_folder=str(FRONTEND / 'public'),
            static_url_path='/static')
app.config.update(SECRET_KEY=keyfile.read_bytes(), MAX_CONTENT_LENGTH=513*1024**2,
                  SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE='Lax')
pool = ThreadPoolExecutor(max_workers=1)
FORMATS = {'.mp4', '.mov', '.mkv', '.avi', '.webm', '.m4v'}
_video_locks = [Lock() for _ in range(16)]
_running = {}
_running_lock = Lock()


@contextmanager
def database():
    with closing(sqlite3.connect(DATA / 'football.sqlite3', timeout=20)) as conn:
        conn.row_factory = sqlite3.Row
        with conn:
            yield conn


with database() as conn:
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, password TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS jobs (
            id TEXT PRIMARY KEY, owner INTEGER NOT NULL, title TEXT NOT NULL,
            source TEXT NOT NULL, created TEXT DEFAULT CURRENT_TIMESTAMP,
            state TEXT DEFAULT 'Menunggu', progress INTEGER DEFAULT 0,
            summary TEXT, error TEXT);
    """)


def ffmpeg_executable():
    for folder in (ROOT / '.vendor', ROOT / '.local-packages'):
        if folder.is_dir() and str(folder) not in sys.path:
            sys.path.append(str(folder))
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()


def compatible_original(folder, source):
    """Only transcode an unannotated copy if the browser cannot play the upload."""
    target = folder / 'original-h264.mp4'
    with _video_locks[hash(folder) % len(_video_locks)]:
        if not target.is_file():
            pending = folder / f'original-{uuid4().hex}.mp4'
            try:
                subprocess.run([
                    ffmpeg_executable(), '-nostdin', '-loglevel', 'error', '-protocol_whitelist', 'file,pipe',
                    '-i', str(folder / source), '-map', '0:v:0', '-map', '0:a:0?',
                    '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-fps_mode', 'vfr',
                    '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p',
                    '-c:a', 'aac', '-movflags', '+faststart', str(pending),
                ], check=True)
                pending.replace(target)
            finally:
                pending.unlink(missing_ok=True)
    return target


@lru_cache(maxsize=1)
def football_model():
    from ultralytics import YOLO
    return YOLO(str(ROOT / 'backend' / 'models' / 'football.pt'))


class AnalysisCancelled(Exception):
    pass


def process(job, filename):
    folder = DATA / job
    cancelled = Event()
    last_update = None

    def check_cancel():
        if cancelled.is_set():
            raise AnalysisCancelled()

    def progress(percent):
        nonlocal last_update
        now = monotonic()
        if last_update is None or now - last_update >= 3:
            with database() as conn:
                conn.execute("UPDATE jobs SET progress=? WHERE id=? AND state='Diproses'", (percent, job))
            last_update = now

    try:
        with _running_lock, database() as conn:
            if not conn.execute("UPDATE jobs SET state='Diproses', progress=0 WHERE id=? AND state IN ('Menunggu','Diproses')", (job,)).rowcount:
                return
            _running[job] = cancelled
        from backend.analyze import analyze
        check_cancel()
        summary = analyze(folder / filename, folder, str(ROOT / 'backend' / 'models' / 'football.pt'), progress,
                          model=football_model(), ffmpeg=ffmpeg_executable(), check_cancel=check_cancel)
        with database() as conn:
            conn.execute("UPDATE jobs SET state='Selesai', progress=100, summary=? WHERE id=? AND state='Diproses'",
                         (json.dumps(summary), job))
    except AnalysisCancelled:
        pass
    except Exception:
        logging.exception('Gagal memproses %s', job)
        with database() as conn:
            conn.execute("UPDATE jobs SET state='Gagal', error=? WHERE id=? AND state='Diproses'",
                         ('Analisis gagal. Periksa apakah video bisa diputar, model tersedia, dan ruang disk cukup.', job))
    finally:
        with _running_lock:
            _running.pop(job, None)
        if cancelled.is_set():
            for name in ('review.mp4', 'tracks.csv'):
                (folder / name).unlink(missing_ok=True)


@app.before_request
def guard():
    if request.endpoint == 'static':
        return
    if request.endpoint not in ('login', 'signup') and not session.get('user'):
        return redirect(url_for('login'))
    session.setdefault('token', secrets.token_urlsafe(32))
    if request.method == 'POST' and not secrets.compare_digest(
            session['token'], request.form.get('token', '')):
        abort(400)


def page(name, title, **props):
    data = dict(page=name, user=session.get('user'), token=session['token'],
                username=(session.get('email') or 'Pengguna').split('@')[0],
                messages=get_flashed_messages(), **props)
    return render_template('index.html', title=title, data=data)


def account(register):
    if request.method == 'GET':
        return page('account', 'Daftar' if register else 'Masuk', register=register)
    email = request.form.get('email', '').strip().lower()
    password = request.form.get('password', '')
    with database() as conn:
        if register:
            if len(email) > 254 or not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', email) or not 8 <= len(password) <= 256:
                flash('Masukkan alamat surel yang valid dan kata sandi sepanjang 8–256 karakter.')
                return redirect(url_for('signup'))
            try:
                conn.execute('INSERT INTO users(email,password) VALUES (?,?)',
                             (email, generate_password_hash(password)))
            except sqlite3.IntegrityError:
                flash('Alamat surel sudah terdaftar. Silakan masuk.')
                return redirect(url_for('login'))
        user = conn.execute('SELECT * FROM users WHERE email=?', (email,)).fetchone()
        if not user or not check_password_hash(user['password'], password):
            flash('Alamat surel atau kata sandi salah.')
            return redirect(url_for('login'))
    session.clear()
    session.update(user=user['id'], email=email, token=secrets.token_urlsafe(32))
    return redirect(url_for('dashboard'))


@app.route('/masuk', methods=['GET', 'POST'])
def login():
    return account(False)


@app.route('/daftar', methods=['GET', 'POST'])
def signup():
    return account(True)


@app.post('/keluar')
def logout():
    session.clear()
    return redirect(url_for('login'))


@app.get('/')
def dashboard():
    with database() as conn:
        jobs = conn.execute('SELECT id,title,state,created FROM jobs WHERE owner=? ORDER BY rowid DESC',
                            (session['user'],)).fetchall()
    return page('dashboard', 'Beranda', jobs=[dict(job) for job in jobs])


@app.get('/studio')
def studio():
    return page('studio', 'Studio Taktik')


@app.errorhandler(413)
def too_large(error):
    flash('Ukuran video maksimal 512 MB.')
    return redirect(url_for('dashboard'))


@app.post('/unggah')
def upload():
    video = request.files.get('video')
    name = Path(video.filename or '').name if video else ''
    ext = Path(name).suffix.lower()
    title = request.form.get('title', '').strip()
    if not 1 <= len(title) <= 200:
        flash('Isi nama pertandingan sepanjang 1–200 karakter.')
        return redirect(url_for('dashboard'))
    if ext not in FORMATS:
        flash('Pilih berkas MP4, MOV, AVI, MKV, M4V, atau WebM.')
        return redirect(url_for('dashboard'))
    job = uuid4().hex
    folder = DATA / job
    folder.mkdir()
    source = 'input' + ext
    path = folder / source
    video.save(path)
    if not 0 < path.stat().st_size <= 512 * 1024**2:
        path.unlink()
        folder.rmdir()
        flash('Pilih berkas video berisi data dengan ukuran maksimal 512 MB.')
        return redirect(url_for('dashboard'))
    with database() as conn:
        conn.execute('INSERT INTO jobs(id,owner,title,source) VALUES (?,?,?,?)',
                     (job, session['user'], title, source))
    pool.submit(process, job, source)
    return redirect(url_for('report', job=job))


def owned(job):
    with database() as conn:
        row = conn.execute('SELECT * FROM jobs WHERE id=? AND owner=?',
                           (job, session['user'])).fetchone()
    return row or abort(404)


@app.get('/analisis/<job>')
def report(job):
    row = owned(job)
    if row['state'] == 'Menghapus':
        return redirect(url_for('delete_job', job=job))
    return page('report', row['title'], job={k: row[k] for k in ('id', 'title', 'state', 'progress', 'error')},
                stats=json.loads(row['summary'] or '{}'))


@app.route('/analisis/<job>/nama', methods=['GET', 'POST'])
def rename_job(job):
    row = owned(job)
    if request.method == 'GET':
        return page('rename_job', 'Ubah nama pertandingan', job={'title': row['title']})
    title = request.form.get('title', '').strip()
    if not 1 <= len(title) <= 200:
        flash('Isi nama pertandingan sepanjang 1–200 karakter.')
        return redirect(url_for('rename_job', job=job))
    with database() as conn:
        if not conn.execute('UPDATE jobs SET title=? WHERE id=? AND owner=?',
                            (title, job, session['user'])).rowcount:
            abort(404)
    return redirect(url_for('dashboard'))


@app.route('/analisis/<job>/hapus', methods=['GET', 'POST'])
def delete_job(job):
    row = owned(job)
    folder = DATA / job
    if not re.fullmatch(r'[0-9a-f]{32}', job) or folder.resolve() != DATA / job:
        abort(404)
    with _running_lock:
        if job in _running or row['state'] in ('Menunggu', 'Diproses'):
            flash('Tunggu proses berhenti sebelum menghapus pertandingan.')
            return redirect(url_for('dashboard'))
        if request.method == 'GET':
            size = sum(p.stat().st_size for p in folder.rglob('*') if p.is_file())
            return page('delete_job', 'Hapus pertandingan', job={'title': row['title']},
                        size=app.jinja_env.filters['filesizeformat'](size))
        with database() as conn:
            conn.execute("UPDATE jobs SET state='Menghapus' WHERE id=? AND owner=?", (job, session['user']))
        try:
            if folder.exists():
                shutil.rmtree(folder)
        except OSError:
            flash('Penghapusan belum selesai. Tutup video yang sedang dibuka, lalu coba hapus lagi.')
        else:
            with database() as conn:
                conn.execute('DELETE FROM jobs WHERE id=? AND owner=?', (job, session['user']))
            flash('Pertandingan dan berkasnya sudah dihapus.')
    return redirect(url_for('dashboard'))


@app.post('/analisis/<job>/batal')
def cancel(job):
    owned(job)
    with _running_lock:
        with database() as conn:
            changed = conn.execute("UPDATE jobs SET state='Dibatalkan' WHERE id=? AND owner=? AND state IN ('Menunggu','Diproses')",
                                   (job, session['user'])).rowcount
        if changed and job in _running:
            _running[job].set()
    return redirect(url_for('report', job=job))


@app.get('/analisis/<job>/taktik')
def tactical_data(job):
    row = owned(job)
    if row['state'] != 'Selesai':
        abort(404)
    from backend.tactical_report import ensure_report
    folder = DATA / job
    try:
        report_file = ensure_report(folder, row['source'])
    except (OSError, ValueError):
        app.logger.exception('Data taktik untuk %s tidak bisa dibaca', job)
        return {'error': 'Rekaman atau data pelacakan tidak dapat dibaca.'}, 422
    return send_from_directory(report_file.parent, report_file.name, mimetype='application/json')


@app.get('/analisis/<job>/taktik/radar/<int:part>')
def radar_chunk(job, part):
    if owned(job)['state'] != 'Selesai':
        abort(404)
    from backend.tactical_report import CACHE_DIR
    return send_from_directory(DATA / job / CACHE_DIR, f'{part}.json', mimetype='application/json')


@app.get('/analisis/<job>/file/<name>')
def artifact(job, name):
    row = owned(job)
    if row['state'] != 'Selesai':
        abort(404)
    folder = DATA / job
    if name == 'asli':
        response = send_from_directory(folder, row['source'])
        response.headers['X-Content-Type-Options'] = 'nosniff'
        response.headers['Content-Security-Policy'] = "sandbox; default-src 'none'"
        return response
    if name == 'asli-kompatibel.mp4':
        path = compatible_original(folder, row['source'])
        return send_from_directory(folder, path.name)
    if name not in ('review.mp4', 'tracks.csv'):
        abort(404)
    return send_from_directory(folder, name, as_attachment=name.endswith('.csv'))


def main():
    port = int(os.environ.get('FOOTBALL_PORT', 5050))
    with closing(sqlite3.connect(DATA / 'worker.sqlite3', timeout=0)) as worker:
        try:
            worker.execute('BEGIN EXCLUSIVE')
        except sqlite3.OperationalError as error:
            if error.sqlite_errorcode == sqlite3.SQLITE_BUSY:
                sys.exit('Server analisis sudah berjalan untuk folder data ini.')
            raise
        with make_server('127.0.0.1', port, app, threaded=True) as server:
            with database() as conn:
                pending = conn.execute("SELECT id,source FROM jobs WHERE state IN ('Menunggu','Diproses') ORDER BY rowid").fetchall()
            for row in pending:
                pool.submit(process, row['id'], row['source'])
            print(f'Garis Main: http://127.0.0.1:{port}/', flush=True)
            server.serve_forever()


if __name__ == '__main__':
    main()
