"""Project observed players and ball onto a pitch registered to the video."""
import csv
import math
from array import array
from bisect import bisect_right
from collections import defaultdict
from itertools import groupby
from pathlib import Path
from typing import NamedTuple

import cv2
import numpy as np

from backend.pitch import PitchCamera, SIZE, project


MAPPING_NOTE = (
    "Posisi kaki pemain dan pusat bola diproyeksikan ke bidang lapangan dari garis yang terlihat. "
    "Jika garis tidak dapat dicocokkan, radar menampilkan posisi dalam gambar kamera tanpa garis lapangan. "
    "Posisi bola yang melambung merupakan perkiraan pada permukaan tanah."
)
ROLES = {"person": "player", "sports ball": "ball", "player": "player",
         "goalkeeper": "goalkeeper", "referee": "referee", "ball": "ball"}
UNIT_CORNERS = np.float32([[0, 0], [1, 0], [1, 1], [0, 1]])


def _clearance(image):
    h, w = image.shape[:2]
    small = cv2.resize(image, (min(320,w), max(1,round(h*min(320,w)/w))), interpolation=cv2.INTER_AREA)
    hsv = cv2.cvtColor(small, cv2.COLOR_BGR2HSV)
    mask = cv2.inRange(hsv, (30, 38, 28), (94, 255, 255))
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return None
    patch = max(contours, key=cv2.contourArea)
    if cv2.contourArea(patch) < .25 * mask.size:
        return None
    mask.fill(0)
    cv2.drawContours(mask, [patch], -1, 255, cv2.FILLED)
    padded = cv2.copyMakeBorder(mask, 1, 1, 1, 1, cv2.BORDER_CONSTANT, value=0)
    return cv2.distanceTransform(padded, cv2.DIST_L2, 5)[1:-1, 1:-1]


class TeamHistory:
    """Use nearby jersey observations on the same track, split at tracking gaps."""
    def __init__(self, csv_path, fps):
        observations = defaultdict(lambda: (array('i'), array('d')))
        with Path(csv_path).open(newline="", encoding="utf-8-sig") as stream:
            for row in csv.DictReader(stream):
                if row["class"] in ("player", "person", "goalkeeper"):
                    team = row.get("team")
                    sign = 1 if team == "A" else -1 if team == "B" else 0
                    frames, votes = observations[int(row["id"])]
                    frames.append(int(row["frame"]))
                    votes.append(sign * float(row["confidence"]))
        self.tracks = {}
        radius = max(2, round(.4 * fps))
        while observations:
            tid, (frames, votes) = observations.popitem()
            times_all, signs_all = np.asarray(frames), np.asarray(votes)
            changes, labels = [], []
            breaks = np.flatnonzero(np.diff(times_all) > max(2, .4 * fps)) + 1
            for times, signs in zip(np.split(times_all, breaks), np.split(signs_all, breaks)):
                left = times.searchsorted(times-radius)
                right = times.searchsorted(times+radius, side="right")
                votes = np.r_[0., signs.cumsum()]
                weights = np.r_[0., np.abs(signs).cumsum()]
                weight = weights[right] - weights[left]
                margin = np.divide(votes[right]-votes[left], weight,
                                   out=np.zeros_like(weight), where=weight > 1e-6)
                previous = ""
                for frame, score, mass in zip(times, margin, weight):
                    if mass < .15:
                        team = ""
                    elif score >= .36:
                        team = "A"
                    elif score <= -.36:
                        team = "B"
                    else:
                        team = previous
                    if not labels or team != labels[-1]:
                        changes.append(int(frame))
                        labels.append(team)
                    previous = team
            self.tracks[tid] = (changes, labels)

    def team(self, tid, frame):
        if tid not in self.tracks:
            return ""
        starts, labels = self.tracks[tid]
        index = bisect_right(starts, frame)-1
        return labels[index] if index >= 0 else ""


class Detection(NamedTuple):
    tid: int
    role: str
    team: str
    confidence: float
    left: float
    top: float
    right: float
    bottom: float


class MainReferee:
    """The detector has one class for all officials. Abstain without in-play evidence."""
    def __init__(self):
        self.track = None
        self.last_seen = -math.inf

    def choose(self, candidates, player_feet, clearance, width, height, now):
        if not candidates or clearance is None:
            return None
        mh, mw = clearance.shape
        scale = np.float32([mw / width, mh / height])
        hull = cv2.convexHull(np.asarray(player_feet, dtype=np.float32) * scale) if len(player_feet) >= 3 else None
        scores = []
        for record, foot, box_height, confidence in candidates:
            x, y = np.asarray(foot) * scale
            if confidence < .35 or not (0 <= x < mw and 0 <= y < mh):
                continue
            depth = clearance[int(y), int(x)]
            body = max(2., box_height * scale[1])
            if depth < max(.04 * mh, .85 * body):
                continue
            incumbent = self.track == record[0] and now - self.last_seen <= .6
            if hull is not None:
                in_play = cv2.pointPolygonTest(hull, (float(x), float(y)), True)
                if in_play < -1.25 * body:
                    continue
            elif not incumbent:
                continue
            quality = min(4., depth / body) + confidence + (1.0 if incumbent else 0.)
            scores.append((quality, record, foot))
        scores.sort(key=lambda candidate: candidate[0], reverse=True)
        if not scores or (len(scores) > 1 and scores[0][0] - scores[1][0] < .3):
            return None
        _, record, foot = scores[0]
        self.track, self.last_seen = record[0], now
        return record, foot

class BallTrack:
    def __init__(self):
        self.position = None
        self.velocity = np.zeros(2)
        self.time = -math.inf

    def choose(self, candidates, players, now, pitch):
        if not candidates:
            return None
        scale = SIZE if pitch else np.float32([55., 32.])
        dt = now - self.time
        if pitch:
            # Penalty spots and the centre spot are frequent, long-lived ball
            # detections. Keep a kick at a spot, or a ball travelling across it.
            viable = []
            for detection, point in candidates:
                x, y = point * SIZE
                on_spot = abs(y-34) < 1.05 and min(abs(x-mark) for mark in (11, 52.5, 94)) < 1.05
                if on_spot:
                    at_feet = any(np.linalg.norm((p-point)*SIZE) <= 2.2 for _,p in players)
                    in_flight = (dt <= .18 and self.position is not None and
                                 np.linalg.norm(self.velocity * SIZE) >= 4 and
                                 np.linalg.norm((point-self.position-dt*self.velocity)*SIZE) <= 1.4)
                    if not at_feet and not in_flight:
                        continue
                viable.append((detection, point))
            candidates = viable
            if not candidates:
                return None
        if self.position is not None and 0 < dt <= .30:
            predicted = self.position + self.velocity * min(dt, .15)
            plausible = []
            for detection, point in candidates:
                delta = np.linalg.norm((point - self.position) * scale)
                if delta <= 2.0 + 43 * dt:
                    error = np.linalg.norm((point - predicted) * scale)
                    plausible.append((detection.confidence - .20*error, detection, point))
            if not plausible:
                return None
            _, chosen, point = max(plausible, key=lambda c: c[0])
            self.velocity = .5*self.velocity + .5*(point-self.position)/dt
        else:
            chosen, point = max(candidates, key=lambda c: c[0].confidence)
            self.velocity.fill(0)
        self.position, self.time = point, now
        return chosen, point


def _contact(ball, players):
    if ball is None:
        return None
    d, _ = ball
    bx, by = (d.left+d.right)/2, (d.top+d.bottom)/2
    scores = []
    for p, _ in players:
        height = max(3., p.bottom-p.top)
        # Scale the contact area to the player's apparent size at this camera depth.
        gap = math.hypot(bx - (p.left+p.right)/2, 1.35*(by-p.bottom)) / height
        scores.append((gap, p))
    scores.sort(key=lambda s: s[0])
    if (not scores or scores[0][0] > .88 or not scores[0][1].team or
            (len(scores) > 1 and scores[1][0]-scores[0][0] < .10)):
        return None
    return scores[0][1].tid


class KeeperTeams:
    """Identify the defending side from the sustained ordering of both outfield units."""
    def __init__(self):
        self.balance = 0.
        self.time = None
        self.known = {}

    def assign(self, players, now):
        xs = {team: [p[0] for d,p in players if d.role == "player" and d.team == team]
              for team in ("A", "B")}
        dt = 0. if self.time is None else min(1., now-self.time)
        self.time = now
        self.balance *= math.exp(-dt/12)
        if min(len(xs["A"]), len(xs["B"])) >= 4:
            separation = float(np.median(xs["B"]) - np.median(xs["A"]))
            if abs(separation) >= .035:
                self.balance += min(.20, max(-.20, separation)) * dt
        left, right = ("A", "B") if self.balance > 0 else ("B", "A")
        result = []
        for d,p in players:
            if d.role == "goalkeeper" and not d.team and .18 <= p[1] <= .82:
                team = self.known.get(d.tid)
                if team is None and abs(self.balance) >= .10:
                    if p[0] < .23:
                        team = left
                    elif p[0] > .77:
                        team = right
                if team:
                    self.known[d.tid] = team
                    d = d._replace(team=team)
            result.append((d,p))
        return result


class Observations:
    def __init__(self):
        self.referee = MainReferee()
        self.ball = BallTrack()
        self.keepers = KeeperTeams()
        self.mode = None

    def frame(self, detections, size, quad, clearance, now, pts, cut):
        pitch = quad is not None
        mode = "pitch" if pitch else "camera"
        if cut or self.mode != mode:
            self.ball = BallTrack()
            self.referee = MainReferee()
            self.keepers = KeeperTeams()
        self.mode = mode
        feet, officials, players, balls = [], [], [], []
        for d in detections:
            x = (d.left+d.right)/2
            feet.append((x, (d.top+d.bottom)/2 if d.role == "ball" else d.bottom))
        coords = np.float32(feet).reshape(-1,2) / size
        if pitch and len(coords):
            transform = cv2.getPerspectiveTransform(np.float32(quad), UNIT_CORNERS)
            coords = project(coords, transform)
        points = []
        for d, point, foot in zip(detections, coords, feet):
            if np.min(point) < -.015 or np.max(point) > 1.015:
                continue
            if d.role == "ball":
                balls.append((d, point))
            elif d.role == "referee":
                officials.append(([d.tid, d.role, ""], foot, d.bottom-d.top, d.confidence))
            else:
                players.append((d, point))
        if pitch:
            players = self.keepers.assign(players, now)
        official = self.referee.choose(officials, [((d.left+d.right)/2, d.bottom) for d,_ in players],
                                       clearance, *size, now)
        ball = self.ball.choose(balls, players, now, pitch)
        objects = list(players)
        if official is not None:
            tid = official[0][0]
            objects.append(next((d,p) for d,p in zip(detections,coords) if d.tid == tid and d.role == "referee"))
        if ball:
            objects.append(ball)
        for d, point in objects:
            points.append([d.tid, d.role, d.team, *[round(min(1., max(0., float(c))), 5) for c in point]])
        return {"t": now, "video_t": pts, "p": points, "mapping": mode,
                "cut": cut, "carrier": _contact(ball, players)}


def iter_frames(csv_path, video_path):
    """Buffer only one camera sampling interval so pans align to each video's frame."""
    cap = cv2.VideoCapture(str(video_path))
    try:
        fps = cap.get(cv2.CAP_PROP_FPS)
        if not cap.isOpened() or not math.isfinite(fps) or fps <= 0:
            raise ValueError("Video sumber untuk peta taktik tidak dapat dibaca.")
        teams = TeamHistory(csv_path, fps)
        interval = max(1, round(fps / 7))
        camera, objects = PitchCamera(), Observations()
        prior_quad = clearance = None
        pending = []
        first_pts = None
        previous_pts = -math.inf
        with Path(csv_path).open(newline="", encoding="utf-8-sig") as stream:
            groups = groupby(csv.DictReader(stream), key=lambda row: int(row["frame"]))
            group = next(groups, None)
            frame = 0
            while cap.grab():
                pts = cap.get(cv2.CAP_PROP_POS_MSEC) / 1000
                if first_pts is None:
                    first_pts = pts if math.isfinite(pts) else 0.
                pts -= first_pts
                if not math.isfinite(pts) or pts <= previous_pts:
                    pts = max(frame/fps, previous_pts + 1/fps)
                previous_pts = pts
                detections = []
                if group is not None and group[0] == frame:
                    for row in group[1]:
                        role, tid = ROLES.get(row["class"]), int(row["id"])
                        if role:
                            detections.append(Detection(tid, role, teams.team(tid,frame), float(row["confidence"]),
                                              *(float(row[k]) for k in ("x1","y1","x2","y2"))))
                    group = next(groups, None)
                if frame % interval == 0:
                    ok, image = cap.retrieve()
                    if not ok:
                        raise ValueError("Frame video sumber tidak dapat dibaca.")
                    size = np.float32(image.shape[1::-1])
                    quad, cut = camera.update(image, [d[4:] for d in detections])
                    for index, (at, clock, rows, boundary) in enumerate(pending):
                        pose = prior_quad
                        if index and cut:
                            pose = None
                        elif prior_quad is not None and quad is not None:
                            pose = prior_quad + (quad-prior_quad)*(index/interval)
                        yield objects.frame(rows, size, pose, clearance, at/fps, clock, boundary)
                    pending.clear()
                    prior_quad, clearance = quad, _clearance(image)
                else:
                    cut = False
                pending.append((frame, pts, detections, cut))
                frame += 1
            for at, clock, rows, cut in pending:
                yield objects.frame(rows, size, prior_quad, clearance, at/fps, clock, cut)
            if not frame or group is not None:
                raise ValueError("Frame video sumber tidak cocok dengan hasil pelacakan.")
    finally:
        cap.release()
