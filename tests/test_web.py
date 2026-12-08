"""Uji alur web dengan potongan pendek rekaman lokal, tanpa mengubah akun pengguna."""
import csv
import io
import json
import os
import re
import tempfile
from pathlib import Path
from threading import Event
from unittest.mock import patch

import cv2


def main():
    with tempfile.TemporaryDirectory() as temp:
        os.environ['FOOTBALL_DATA'] = temp
        from backend import app

        def props(response):
            return json.loads(re.search(rb'id="page-data">(.*?)</script>', response.data, re.S)[1])

        def token(client, page):
            response = client.get(page)
            assert response.status_code == 200
            return props(response)['token']

        def account(client, page, email):
            response = client.post(page, data=dict(token=token(client, page),
                                   email=email, password='uji-akun-123'), follow_redirects=True)
            assert props(response)['page'] == 'dashboard'

        first, second = app.app.test_client(), app.app.test_client()
        account(first, '/daftar', 'satu@example.org')
        first.post('/keluar', data={'token': token(first, '/')})
        assert first.get('/').status_code == 302
        account(first, '/masuk', 'satu@example.org')
        account(second, '/daftar', 'dua@example.org')
        path = Path(temp) / 'cuplikan.mp4'
        cap = cv2.VideoCapture(str(app.ROOT / 'examples' / 'pertandingan.mp4'))
        writer = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*'mp4v'), 25, (1280, 720))
        for _ in range(12):
            ok, frame = cap.read()
            assert ok
            writer.write(cv2.resize(frame, (1280, 720)))
        writer.release()
        cap.release()
        # Hold the worker after its first encoded frame so both cancellation paths are deterministic.
        from backend import analyze
        original_analyze = analyze.analyze
        first_frame, resume = Event(), Event()

        def pause_analysis(source, output, model_path, progress, **options):
            def pause_once(percent):
                progress(percent)
                first_frame.set()
                assert resume.wait(60)
            return original_analyze(source, output, model_path, pause_once, **options)

        def upload_clip():
            return first.post('/unggah', data=dict(token=token(first, '/'), title='Laga uji',
                              video=(io.BytesIO(path.read_bytes()), path.name))).location

        with patch.object(analyze, 'analyze', pause_analysis):
            running = upload_clip()
            try:
                assert first_frame.wait(180)
                queued = upload_clip()
                for url in (queued, running):
                    assert props(first.get(url))['job']['state'] in ('Diproses', 'Menunggu')
                    first.post(url + '/hapus', data={'token': token(first, '/')})
                    assert props(first.get(url))['job']['state'] in ('Diproses', 'Menunggu')
                    assert second.post(url + '/batal', data={'token': token(second, '/')}).status_code == 404
                    assert first.post(url + '/batal').status_code == 400
                    first.post(url + '/batal', data={'token': token(first, '/')})
                    assert b'Dibatalkan' in first.get(url).data
            finally:
                resume.set()
            app.pool.submit(lambda: None).result(timeout=60)
            for url in (queued, running):
                job_folder = Path(temp) / url.split('/')[-1]
                assert {item.name for item in job_folder.iterdir()} == {'input.mp4'}
                assert b'Dibatalkan' in first.get(url).data
        for title in ('', '   '):
            rejected = first.post('/unggah', data=dict(token=token(first, '/'), title=title,
                                  video=(io.BytesIO(path.read_bytes()), path.name)))
            assert rejected.location == '/'
        result = first.post('/unggah', data=dict(token=token(first, '/'), title='Final liga',
                            video=(io.BytesIO(path.read_bytes()), path.name)))
        report = result.location
        assert report.startswith('/analisis/')
        assert b'Final liga' in first.get('/').data and b'Final liga' not in second.get('/').data
        for url in (report, report + '/file/review.mp4', report + '/file/tracks.csv',
                    report + '/file/asli', report + '/file/asli-kompatibel.mp4',
                    report + '/taktik', report + '/taktik/radar/1'):
            assert second.get(url).status_code == 404
        app.pool.shutdown(wait=True)
        report_data = props(first.get(report))
        assert report_data['page'] == 'report' and report_data['job']['state'] == 'Selesai'
        assert 'share' in report_data['stats']
        with first.get(report + '/file/tracks.csv') as response:
            rows = list(csv.DictReader(io.StringIO(response.data.decode())))
            assert rows and {'A', 'B'} <= {row['team'] for row in rows}
            print('Kelas:', sorted({row['class'] for row in rows}), 'Deteksi:', len(rows))
        with first.get(report + '/file/review.mp4') as response:
            assert response.status_code == 200 and b'avc1' in response.data
        review = cv2.VideoCapture(str(Path(temp) / report.split('/')[-1] / 'review.mp4'))
        try:
            assert review.get(cv2.CAP_PROP_FPS) == 25
            assert [review.get(prop) for prop in (cv2.CAP_PROP_FRAME_WIDTH, cv2.CAP_PROP_FRAME_HEIGHT)] == [1280, 720]
            assert sum(1 for _ in iter(lambda: review.grab(), False)) == 12
        finally:
            review.release()
        with first.get(report + '/file/asli', headers={'Range': 'bytes=0-63'}) as response:
            assert response.status_code == 206 and response.data == path.read_bytes()[:64]
        with first.get(report + '/file/asli-kompatibel.mp4') as response:
            assert response.status_code == 200 and b'avc1' in response.data
        with first.get(report + '/taktik') as response:
            assert response.status_code == 200
            data = response.get_json()
            assert data['mapping']['total_frames'] == 12
            assert len(data['frames']) == 12
            assert data['frames'][0]['t'] == 0 and data['frames'][-1]['t'] > 0
            metrics = data['metrics']
            for team in ('A', 'B'):
                assert sum(map(sum, metrics['heat'][team])) > 0
                assert metrics['formation'][team]
            assert metrics['report']
        delete = report + '/hapus'
        assert props(first.get(delete))['page'] == 'delete_job'
        assert second.post(delete, data={'token': token(second, '/')}).status_code == 404
        assert first.post(delete).status_code == 400
        assert first.post(delete, data={'token': token(first, delete)}).status_code == 302
        assert first.get(report).status_code == 404
        assert not (Path(temp) / report.split('/')[-1]).exists()
        print('Alur web, penghapusan pertandingan, dan pembatasan akses antar akun berhasil diuji.')


if __name__ == '__main__':
    main()
