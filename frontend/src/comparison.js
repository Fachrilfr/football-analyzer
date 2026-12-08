function atOrBefore(entries, clock, time) {
  let lo = 0, hi = entries.length - 1;
  // Container and browser timestamps can differ by a few microseconds.
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (entries[mid][clock] > time + .00001) hi = mid - 1;
    else lo = mid;
  }
  return lo;
}

class RadarFrames {
  constructor(data, firstUrl, ready) {
    this.starts = data.chunks;
    this.fps = data.fps;
    this.cache = new Map([[0, data.frames]]);
    this.pending = new Map();
    this.failed = new Set();
    this.base = new URL(firstUrl, document.baseURI);
    this.ready = ready;
    this.focus = 0;
  }

  load(part) {
    if (part < 0 || part >= this.starts.length || this.failed.has(part)) return null;
    if (this.cache.has(part)) return this.cache.get(part);
    if (this.pending.has(part)) return this.pending.get(part).promise;
    const controller = new AbortController();
    const promise = fetch(new URL(String(part), this.base), { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Posisi tidak tersedia');
        return response.json();
      })
      .then(frames => {
        if (controller.signal.aborted) return null;
        this.cache.set(part, frames);
        return frames;
      })
      .catch(() => {
        if (!controller.signal.aborted) this.failed.add(part);
        return null;
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          this.pending.delete(part);
          if (part === this.focus) this.ready();
        }
      });
    this.pending.set(part, { promise, controller });
    return promise;
  }

  at(time, clock) {
    const part = atOrBefore(this.starts, clock, time);
    if (part !== this.focus) {
      this.focus = part;
      for (const index of this.cache.keys()) {
        if (index !== 0 && Math.abs(index - part) > 1) this.cache.delete(index);
      }
      for (const [index, request] of this.pending) {
        if (Math.abs(index - part) > 1) {
          request.controller.abort();
          this.pending.delete(index);
        }
      }
    }
    const frames = this.cache.get(part);
    if (!frames) {
      this.load(part);
      return null;
    }
    const index = atOrBefore(frames, clock, time);
    if (index + Math.ceil(this.fps * 2) >= frames.length) this.load(part + 1);
    return { frame: frames[index], part, index, length: frames.length };
  }

  async adjacent(entry, direction) {
    const next = entry.index + direction;
    if (next >= 0 && next < entry.length) return this.cache.get(entry.part)[next];
    const neighbor = await this.load(entry.part + direction);
    return neighbor?.at(direction > 0 ? 0 : -1);
  }
}

function timestamp(seconds) {
  const ticks = Math.round(seconds * 100);
  const two = n => String(n).padStart(2, '0');
  return two(Math.floor(ticks / 6000)) + ':' + two(Math.floor(ticks / 100) % 60) + ',' + two(ticks % 100);
}

export function setupComparison(paint, snapshot) {
  const el = id => document.getElementById(id);
  const film = el('review-film'), select = el('review-source');
  const back = el('frame-back'), next = el('frame-next'), capture = el('tac-capture');
  const notice = el('film-notice'), retry = el('radar-retry'), timeLabel = el('tac-live-time');
  let timeline, entry, pendingSource, callback, lastTime = 0, initialSnapshot = false;
  let compatible = false;
  const clock = () => select.value === 'original' ? 'video_t' : 't';
  select.disabled = false;

  function mediaNotice(message) {
    notice.textContent = message;
    notice.hidden = !message;
  }

  function show(time, force = false) {
    lastTime = time;
    if (!timeline || pendingSource || film.error) return;
    const match = timeline.at(time, clock());
    const failed = timeline.failed.has(timeline.focus);
    retry.hidden = !failed;
    if (match?.frame !== entry?.frame || !match || force) {
      paint(match?.frame.p || [], match ? '' : failed ? 'Posisi radar gagal dimuat.' : 'Memuat posisi…', match?.frame.mapping);
      timeLabel.textContent = match ? timestamp(match.frame[clock()]) : '··:··';
    }
    entry = match;
    back.disabled = !entry || (entry.part === 0 && entry.index === 0);
    next.disabled = !entry || (entry.part === timeline.starts.length - 1 && entry.index === entry.length - 1);
    capture.disabled = !entry;
    if (entry && !initialSnapshot) {
      snapshot({ ...entry.frame, t: entry.frame[clock()] });
      initialSnapshot = true;
    }
  }

  function stop() {
    if (callback === undefined) return;
    if (film.cancelVideoFrameCallback) film.cancelVideoFrameCallback(callback);
    else cancelAnimationFrame(callback);
    callback = undefined;
  }

  function schedule() {
    if (!timeline || film.paused || film.ended || film.seeking || callback !== undefined) return;
    function drawn(time) {
      callback = undefined;
      show(time);
      schedule();
    }
    callback = film.requestVideoFrameCallback
      ? film.requestVideoFrameCallback((_, metadata) => drawn(metadata.mediaTime))
      : requestAnimationFrame(() => drawn(film.currentTime));
  }

  function changeSource(url, position, resume) {
    stop();
    film.pause();
    pendingSource = { position, resume };
    entry = null;
    back.disabled = next.disabled = capture.disabled = true;
    paint([], 'Menunggu video…');
    film.src = url;
  }

  select.addEventListener('change', () => {
    const original = select.value === 'original';
    const url = original && compatible ? film.dataset.compatible : select.selectedOptions[0].dataset.src;
    const position = entry?.frame[clock()] ?? pendingSource?.position ?? film.currentTime;
    mediaNotice('');
    changeSource(url, position, pendingSource?.resume ?? !film.paused);
  });
  function mediaError() {
    if (select.value === 'original' && !compatible) {
      compatible = true;
      mediaNotice('Menyiapkan salinan video asli yang dapat diputar di peramban ini.');
      changeSource(film.dataset.compatible, pendingSource?.position ?? lastTime, pendingSource?.resume ?? !film.paused);
    } else {
      stop();
      pendingSource = null;
      entry = null;
      back.disabled = next.disabled = capture.disabled = true;
      paint([], 'Video tidak dapat diputar.');
      mediaNotice('Video gagal diputar. Pilih tampilan video lain atau muat ulang halaman.');
    }
  }
  film.addEventListener('error', mediaError);
  film.addEventListener('loadedmetadata', () => {
    const target = pendingSource;
    pendingSource = null;
    mediaNotice('');
    if (target) {
      film.currentTime = Number.isFinite(film.duration) ? Math.min(target.position, film.duration) : target.position;
      if (target.resume) film.play().catch(() => mediaNotice('Tekan putar untuk melanjutkan.'));
    }
    show(film.currentTime, true);
  });
  film.addEventListener('playing', schedule);
  film.addEventListener('pause', () => { stop(); show(film.currentTime); });
  film.addEventListener('seeking', () => { stop(); show(film.currentTime); });
  film.addEventListener('seeked', () => { show(film.currentTime); schedule(); });
  film.addEventListener('ended', () => { stop(); show(film.currentTime); });
  if (film.error) mediaError();

  async function step(direction) {
    if (!entry) return;
    const anchor = entry.frame;
    film.pause();
    const frame = await timeline.adjacent(entry, direction);
    if (entry?.frame !== anchor || !film.paused) return;
    if (frame) {
      film.currentTime = frame[clock()] + .000001;
      show(film.currentTime);
    } else {
      mediaNotice('Bingkai berikutnya gagal dimuat. Coba muat ulang posisi.');
      retry.hidden = false;
    }
  }
  back.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  capture.addEventListener('click', () => {
    if (entry) snapshot({ ...entry.frame, t: entry.frame[clock()] });
  });
  retry.addEventListener('click', () => {
    if (!timeline) { location.reload(); return; }
    timeline.failed.clear();
    mediaNotice('');
    show(film.currentTime, true);
  });
  return {
    playPass(pass) {
      const position = Math.max(0, (clock() === 'video_t' ? pass.video_start : pass.start) - .5);
      if (pendingSource) {
        pendingSource.position = position;
        pendingSource.resume = true;
      } else {
        film.currentTime = position;
        film.play().catch(() => mediaNotice('Tekan putar untuk melihat umpan ini.'));
      }
      film.scrollIntoView({ block: 'center' });
      film.focus({ preventScroll: true });
    },
    attach(data) {
      timeline = new RadarFrames(data, el('tac-panel').dataset.chunkUrl, () => show(lastTime, true));
      show(film.currentTime, true);
      schedule();
    },
    unavailable() {
      paint([], 'Data radar gagal dimuat.');
      retry.hidden = false;
    },
  };
}
