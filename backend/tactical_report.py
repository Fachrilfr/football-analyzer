"""Cache per-frame radar positions alongside the tactical summary."""
import json
import math
from threading import Lock
from uuid import uuid4

import cv2

from backend.spatial import MAPPING_NOTE, iter_frames
from backend.tactics import compute_tactics


CACHE_DIR = 'tactics-v4'
FRAMES_PER_CHUNK = 256
_locks = [Lock() for _ in range(16)]


def write_json(path, data):
    with path.open('w', encoding='utf-8') as stream:
        json.dump(data, stream, ensure_ascii=False, separators=(',', ':'), allow_nan=False)


def build_report(stage, csv_path, video, fps):
    starts, first_chunk, chunk = [], [], []
    mapped = total = 0

    def flush():
        first = chunk[0]
        index = len(starts)
        starts.append({'t': first['t'], 'video_t': first['video_t']})
        if index == 0:
            first_chunk.extend(chunk)
        else:
            write_json(stage / f'{index}.json', chunk)
        chunk.clear()

    def observations():
        nonlocal mapped, total
        for frame in iter_frames(csv_path, video):
            mapped += frame['mapping'] == 'pitch'
            total += 1
            chunk.append({key: frame[key] for key in ('t', 'video_t', 'p', 'mapping')})
            if len(chunk) == FRAMES_PER_CHUNK:
                flush()
            yield frame

    metrics = compute_tactics(observations(), fps)
    if chunk:
        flush()
    if not total:
        raise ValueError('Tidak ada frame yang bisa dipetakan.')
    write_json(stage / 'summary.json', dict(
        fps=fps, frames=first_chunk, chunks=starts, metrics=metrics,
        mapping=dict(description=MAPPING_NOTE, pitch_frames=mapped, total_frames=total)))


def ensure_report(folder, source):
    target = folder / CACHE_DIR / 'summary.json'
    with _locks[hash(folder) % len(_locks)]:
        if target.is_file():
            return target
        video = folder / source
        capture = cv2.VideoCapture(str(video))
        try:
            fps = capture.get(cv2.CAP_PROP_FPS)
        finally:
            capture.release()
        if not math.isfinite(fps) or fps <= 0:
            raise ValueError('Video asli tidak dapat dibaca.')
        # Publish the index and all of its chunks as a unit, even after a retry.
        # A cache moved out of a private Windows temp directory keeps that
        # directory's ACL. Stage next to the final cache to inherit the job ACL.
        stage = folder / f'.{CACHE_DIR}-{uuid4().hex}'
        stage.mkdir()
        try:
            build_report(stage, folder / 'tracks.csv', video, fps)
            try:
                stage.rename(target.parent)
            except OSError:
                if not target.is_file():
                    raise
        finally:
            if stage.exists():
                for generated in stage.iterdir():
                    generated.unlink()
                stage.rmdir()
    return target
