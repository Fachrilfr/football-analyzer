"""Regression for side officials, missing officials, and seeking across radar chunks."""
import csv
import json
import tempfile
from pathlib import Path

import cv2
import numpy as np

from backend.tactical_report import FRAMES_PER_CHUNK, ensure_report
from backend.pitch import CORNERS, PitchCamera, project
from backend.spatial import BallTrack, Detection, TeamHistory
from backend.tactics import compute_tactics


def pitch_registration():
    camera = PitchCamera()
    for pan in (0, 18, 38):
        pixels = np.float32([[-100, 75], [695, 85], [1030, 416], [-420, 383]]) + [pan, 0]
        matrix = cv2.getPerspectiveTransform(CORNERS, pixels.astype(np.float32))
        image = np.full((440, 768, 3), (31, 125, 59), np.uint8)

        def paint(points, closed=False):
            projected = np.rint(project(points, matrix)).astype(np.int32)
            cv2.polylines(image, [projected], closed, (215, 230, 220), 2, cv2.LINE_AA)

        paint(CORNERS, True)
        paint([[52.5, 0], [52.5, 68]])
        angle = np.linspace(0, 2*np.pi, 150)
        paint(np.column_stack((52.5 + 9.15*np.cos(angle), 34 + 9.15*np.sin(angle))), True)
        for x, front in ((0, 16.5), (105, 88.5)):
            paint([[x, 13.84], [front, 13.84], [front, 54.16], [x, 54.16]])
        quad, _ = camera.update(image, [])
        assert quad is not None
        inverse = cv2.getPerspectiveTransform(np.float32(quad), CORNERS)
        landmarks = np.float32([[14.5, 32], [18.5, 32], [86.5, 34], [90.5, 34], [52.5, 34]])
        estimated = project(project(landmarks, matrix) / [768, 440], inverse)
        assert np.max(np.linalg.norm(estimated-landmarks, axis=1)) < 1.5, estimated
    assert camera.update(np.full_like(image, (30, 125, 50)), [])[0] is None


def tracking_evidence(folder):
    path = folder / 'jerseys.csv'
    with path.open('w', newline='') as stream:
        rows = csv.writer(stream)
        rows.writerow(('frame','class','id','team','confidence'))
        for i in range(75):
            rows.writerow((i, 'player', 1, 'B' if i == 14 or i >= 50 else 'A', .9))
    teams = TeamHistory(path, 25)
    assert all(teams.team(1, i) == 'A' for i in range(40))
    assert teams.team(1, 70) == 'B'
    tracker = BallTrack()
    ball = Detection(1, 'ball', '', .95, 10,10,15,15)
    spot = (ball, np.float32([94/105, .5]))
    moving = (ball._replace(tid=2, confidence=.74), np.float32([.68,.42]))
    assert tracker.choose([spot, moving], [], 0, True)[0].tid == 2
    assert tracker.choose([spot], [], 1, True) is None


def pass_events():
    a = [1,'player','A',.35,.4]
    b = [2,'player','A',.49,.42]
    c = [3,'player','B',.52,.45]
    points = [a,b,c]
    def frame(i, player, ball=True, cut=False):
        objects = points + ([[7,'ball','',.35+i*.004,.4]] if ball else [])
        return dict(t=i/25, video_t=1+i/25, p=objects, mapping='pitch',
                    carrier=player[0] if player else None, cut=cut)
    frames = [frame(i, a if i < 3 else b if i >= 29 else None, not 9 <= i < 16) for i in range(33)]
    frames.extend(frame(i,c) for i in range(33,38))
    frames.extend(frame(i,b,cut=i == 38) for i in range(38,43))
    frames.extend(frame(i,None,False) for i in range(43,73))
    frames.extend(frame(i,a) for i in range(73,77))
    metrics = compute_tactics(frames, 25)
    red = metrics['network']['A']
    assert red['total'] == red['mapped'] == 1 and metrics['network']['B']['total'] == 0
    assert red['events'][0]['video_start'] == 1.08
    assert metrics['transitions']['B'] == 1 and metrics['transitions']['A'] == 0


def main():
    pitch_registration()
    pass_events()
    with tempfile.TemporaryDirectory() as temp:
        folder = Path(temp)
        tracking_evidence(folder)
        video = folder / 'input.avi'
        fps, width, height = 25, 320, 180
        writer = cv2.VideoWriter(str(video), cv2.VideoWriter_fourcc(*'MJPG'), fps, (width, height))
        assert writer.isOpened()
        image = np.zeros((height, width, 3), dtype=np.uint8)
        image[35:156] = (40, 135, 48)
        count = FRAMES_PER_CHUNK + 5
        with (folder / 'tracks.csv').open('w', newline='') as stream:
            rows = csv.writer(stream)
            rows.writerow(('frame', 'id', 'class', 'team', 'confidence', 'x1', 'y1', 'x2', 'y2'))
            for i in range(count):
                writer.write(image)
                players = [(1, 'player', 'A', 55, 60), (2, 'player', 'B', 110, 130),
                           (3, 'player', 'A', 200, 65), (4, 'player', 'B', 260, 115)]
                officials = [(10, 'referee', '', 110, 36), (12, 'referee', '', 190, 154)]
                if i < 24 or i >= 100:
                    officials.append((11, 'referee', '', 130 + i // 10, 90))
                for tid, role, team, x, y in players + officials:
                    rows.writerow((i, tid, role, team, .9, x-3, y-12, x+3, y))
        writer.release()
        path = ensure_report(folder, video.name)
        data = json.loads(path.read_text('utf-8'))
        assert len(data['chunks']) == 2
        tail = json.loads((path.parent / '1.json').read_text())
        assert tail[0]['video_t'] == data['chunks'][1]['video_t']
        all_frames = data['frames'] + tail
        assert len(all_frames) == count
        for i, frame in enumerate(all_frames):
            assert frame['mapping'] == 'camera'
            expected_ref = [11] if i < 24 or i >= 100 else []
            assert [p[0] for p in frame['p'] if p[1] == 'referee'] == expected_ref, i
            assert abs(frame['video_t'] - i/fps) < .00001
        print('Radar menyimpan semua frame, termasuk saat hanya hakim garis terlihat.')


if __name__ == '__main__':
    main()
