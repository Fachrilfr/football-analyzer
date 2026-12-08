import argparse
import csv
import math
import os
import subprocess
from contextlib import ExitStack, contextmanager
from pathlib import Path
from uuid import uuid4

import cv2
from ultralytics import YOLO
from backend.match_stats import MatchStats


def assign_ids(boxes, tracks, frame, next_id):
    """Match nearby centers of the same class, closest pairs first."""
    centers = [((x + r) / 2, (y + b) / 2) for _, x, y, r, b, _ in boxes]
    pairs = []
    for i, (cls, x, y, r, b, _) in enumerate(boxes):
        for tid, (old_cls, center, seen) in tracks.items():
            if cls == old_cls and frame - seen <= 8:
                distance = math.dist(centers[i], center)
                if distance <= max(25, b - y, r - x):
                    pairs.append((distance, i, tid))
    ids, used = {}, set()
    for _, i, tid in sorted(pairs):
        if i not in ids and tid not in used:
            ids[i] = tid
            used.add(tid)
    for i, box in enumerate(boxes):
        if i not in ids:
            ids[i] = next_id
            next_id += 1
        tracks[ids[i]] = (box[0], centers[i], frame)
    return ids, next_id


@contextmanager
def video_encoder(path, fps, size, ffmpeg, check_cancel):
    if ffmpeg is None:
        writer = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*'mp4v'), fps, size)
        try:
            if not writer.isOpened():
                raise RuntimeError('Encoder MP4 tidak tersedia.')
            yield writer.write
        finally:
            writer.release()
        return

    width, height = size
    command = [ffmpeg, '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgr24',
               '-s', f'{width}x{height}', '-framerate', str(fps), '-i', 'pipe:0',
               '-an', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-c:v', 'libx264',
               '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(path)]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
        try:
            yield encoder.stdin.write
            encoder.stdin.close()
            while encoder.poll() is None:
                if check_cancel:
                    check_cancel()
                try:
                    encoder.wait(timeout=0.25)
                except subprocess.TimeoutExpired:
                    continue
            if encoder.returncode:
                raise RuntimeError('Gagal menyimpan video beranotasi.')
        finally:
            if encoder.poll() is None:
                encoder.kill()


def analyze(source, output, model_path, progress=None, *, model=None, ffmpeg=None, check_cancel=None):
    if model is None:
        model = YOLO(model_path)
    roles = ('person', 'sports ball', 'player', 'ball', 'goalkeeper', 'referee')
    classes = {k: v.lower() for k, v in model.names.items() if v.lower() in roles}
    if not classes:
        raise ValueError('Model harus mengenali person atau sports ball.')
    cap = cv2.VideoCapture(str(source))
    try:
        ok, image = cap.read()
        if not ok:
            raise ValueError(f'Video tidak dapat dibaca: {source}')
        fps = cap.get(cv2.CAP_PROP_FPS)
        if not math.isfinite(fps) or fps <= 0:
            raise ValueError('FPS video tidak valid.')
        output.mkdir(parents=True, exist_ok=True)
        with ExitStack() as cleanup:
            height, width = image.shape[:2]
            video_name = 'review.mp4' if ffmpeg else 'video.mp4'
            # Stage beside the outputs to inherit the job folder's permissions on Windows.
            prefix = f'.analysis-{uuid4().hex}'
            video_stage = output / f'{prefix}.mp4'
            tracks_stage = output / f'{prefix}.csv'
            for path in (video_stage, tracks_stage):
                cleanup.callback(path.unlink, missing_ok=True)
            frame, next_id, tracks = 0, 1, {}
            stats = MatchStats()
            total = cap.get(cv2.CAP_PROP_FRAME_COUNT)
            with (video_encoder(video_stage, fps, (width, height), ffmpeg, check_cancel) as write_frame,
                  tracks_stage.open('w', newline='', encoding='utf-8') as stream):
                rows = csv.writer(stream)
                rows.writerow(('frame', 'seconds', 'id', 'class', 'confidence', 'x1', 'y1', 'x2', 'y2', 'team'))
                while ok:
                    if check_cancel:
                        check_cancel()
                    result = model.predict(image, classes=list(classes), conf=0.2, verbose=False)[0]
                    boxes = [(int(c), int(x), int(y), int(r), int(b), score)
                             for x, y, r, b, score, c in result.boxes.data.cpu().tolist()]
                    tracks = {k: v for k, v in tracks.items() if frame - v[2] <= 8}
                    ids, next_id = assign_ids(boxes, tracks, frame, next_id)
                    teams = stats.observe(image, boxes, ids, classes)
                    for i, (cls, x, y, r, b, score) in enumerate(boxes):
                        label = classes[cls]
                        team = 'AB'[teams[i]] if i in teams else ''
                        color = {'A': (150, 230, 130), 'B': (75, 160, 255)}.get(team, (220, 215, 70))
                        cv2.rectangle(image, (x, y), (r, b), color, 2)
                        cv2.putText(image, f'{label} {team} #{ids[i]}', (x, max(y-4, 14)), cv2.FONT_HERSHEY_SIMPLEX, 0.5, color, 1)
                        rows.writerow((frame, round(frame/fps, 3), ids[i], label, round(score, 4), x, y, r, b, team))
                    write_frame(image)
                    frame += 1
                    if progress and (frame == 1 or frame % 10 == 0):
                        progress(min(99, round(99 * frame / total, 2)) if total > 0 else 1)
                    ok, image = cap.read()
            os.replace(video_stage, output / video_name)
            os.replace(tracks_stage, output / 'tracks.csv')
            print(f'{frame} frame selesai. Hasil: {output.resolve()}')
            return stats.summary(fps)
    finally:
        cap.release()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Analisis orang dan bola pada video sepak bola.')
    parser.add_argument('video', type=Path)
    parser.add_argument('--output', type=Path, default=Path('hasil'))
    parser.add_argument('--model', default=str(Path(__file__).parent / 'models' / 'yolov8n.pt'))
    args = parser.parse_args()
    if args.video.resolve() == (args.output / 'video.mp4').resolve():
        parser.error('Gunakan folder hasil yang berbeda dari lokasi video masukan.')
    if not args.video.is_file():
        parser.error(f'File video tidak ditemukan: "{args.video}". Masukkan lokasi file video Anda.')
    try:
        analyze(args.video, args.output, args.model)
    except ValueError as error:
        parser.exit(1, f'Error: {error}\n')
