"""Register broadcast frames against painted landmarks on a 105 × 68 m pitch."""
import math
from typing import NamedTuple

import cv2
import numpy as np


SIZE = np.float32([105., 68.])
CORNERS = np.float32([[0, 0], [105, 0], [105, 68], [0, 68]])


def _line(a, b):
    return np.linspace(a, b, max(4, math.ceil(math.dist(a, b))), dtype=np.float32)


def _markings():
    lines = [_line((0, 0), (105, 0)), _line((0, 68), (105, 68)),
             _line((52.5, 0), (52.5, 68))]
    angle = np.linspace(0, 2 * np.pi, 96, endpoint=False)
    circle = 9.15 * np.column_stack((np.cos(angle), np.sin(angle)))
    lines.append(circle + [52.5, 34])
    for goal, sign in ((0, 1), (105, -1)):
        lines.append(_line((goal, 0), (goal, 68)))
        for depth, half in ((16.5, 20.16), (5.5, 9.16)):
            front = goal + sign * depth
            lines.extend((_line((front, 34-half), (front, 34+half)),
                          _line((goal, 34-half), (front, 34-half)),
                          _line((goal, 34+half), (front, 34+half))))
        arc = circle[circle[:, 0] * sign >= 5.5] + [goal + sign * 11, 34]
        lines.append(arc)
    return np.float32(np.vstack(lines)), np.concatenate([np.full(len(p), i) for i, p in enumerate(lines)])


MARKS, LINE_IDS = _markings()
CIRCLE = MARKS[LINE_IDS == 3]


def project(points, matrix):
    return cv2.perspectiveTransform(np.float32(points).reshape(1, -1, 2), matrix)[0]


class Paint(NamedTuple):
    region: np.ndarray
    mask: np.ndarray
    distance: np.ndarray
    labels: np.ndarray
    nearest: np.ndarray


def _evidence(image, boxes):
    h, w = image.shape[:2]
    blue, green, red = cv2.split(image)
    grass = np.uint8((green > 1.10 * red) & (green > 1.18 * blue) & (green > 30))
    grass = cv2.morphologyEx(grass, cv2.MORPH_CLOSE, np.ones((11, 11), np.uint8))
    contours, _ = cv2.findContours(grass, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    region = np.zeros((h, w), np.uint8)
    if contours:
        cv2.drawContours(region, [max(contours, key=cv2.contourArea)], -1, 255, cv2.FILLED)
    for x1, y1, x2, y2 in boxes:
        cv2.rectangle(region, (x1-1, y1-1), (x2+1, y2+1), 0, -1)
    # Paint is locally brighter in the blue channel than the surrounding green turf.
    highlight = cv2.morphologyEx(blue, cv2.MORPH_TOPHAT,
                                 cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    paint = np.uint8((highlight >= 16) & (region != 0))
    dist, labels = cv2.distanceTransformWithLabels(1 - paint, cv2.DIST_L2, 5,
                                                    labelType=cv2.DIST_LABEL_PIXEL)
    pixels = np.column_stack(np.nonzero(paint))[:, ::-1]
    nearest = np.vstack(([0, 0], pixels)).astype(np.float32)
    return Paint(region, paint, dist, labels, nearest)


def _segments(paint):
    h, w = paint.shape
    found = cv2.HoughLinesP(paint, 1, np.pi / 540, max(20, w // 20),
                            minLineLength=w * .075, maxLineGap=max(4, w // 64))
    horizontal, vertical = [], []
    if found is None:
        return horizontal, vertical
    for x, y, xx, yy in sorted(found[:, 0].tolist(), key=lambda seg: -math.dist(seg[:2], seg[2:])):
        dx, dy = xx - x, yy - y
        if abs(dy) < .34 * abs(dx):
            slope = dy / dx
            middle = y + slope * (.5 * w - x)
            bucket, extent = horizontal, w
        elif abs(dy) > .50 * abs(dx):
            slope = dx / dy
            middle = x + slope * (.5 * h - y)
            bucket, extent = vertical, h
        else:
            continue
        if all(abs(middle - m) + .25 * extent * abs(slope - s) > 6 for m, s in bucket):
            bucket.append((middle, slope))
    return horizontal, vertical


def _intersection(across, along, w, h):
    y, a = across  # y at mid-width; x at mid-height
    x, b = along
    u = (x + b * (y - .5 * h - a * .5 * w)) / (1 - a * b)
    return np.array([u, y + a * (u - .5 * w)])


def _circle_hypotheses(far, near, far_slope, near_slope, ratios, scales, distance):
    """Test the two remaining camera parameters against the circumference."""
    k, s = (a.reshape(-1, 1) for a in np.meshgrid(ratios, scales))
    width, height = distance.shape[1], distance.shape[0]
    x = CIRCLE[::2, 0] - 52.5
    y = CIRCLE[::2, 1] / 68
    delta = far - near
    v = s * (near_slope - far_slope) / (delta[1] - near_slope * delta[0])
    ux, uy = far[0] * v + s, far[1] * v + far_slope * s
    denominator = 1 - y + k*y + v*x
    xx = np.rint((far[0]*(1-y) + near[0]*k*y + ux*x) / denominator).astype(int)
    yy = np.rint((far[1]*(1-y) + near[1]*k*y + uy*x) / denominator).astype(int)
    inside = (xx >= 0) & (xx < width) & (yy >= 0) & (yy < height)
    error = distance[yy.clip(0, height-1), xx.clip(0, width-1)]
    scores = (inside * np.maximum(0, 1 - error/6)).mean(axis=1)
    i = scores.argmax()
    col_x = np.array([ux[i, 0], uy[i, 0], v[i, 0]])
    start = np.r_[far, 1.]
    col_y = (k[i, 0] * np.r_[near, 1.] - start) / 68
    matrix = np.column_stack((col_x, col_y, start - 52.5*col_x))
    return scores[i], k[i, 0], s[i, 0], matrix


def _centre_seed(lines, distance):
    """The halfway line fixes x. Touchlines and the known circle radius fix perspective."""
    h, w = distance.shape
    across, along = lines
    upper = [line for line in across if 0 < line[0] < .53*h][:4]
    lower = [line for line in across if .55*h < line[0] < h+1][:3]
    ratios = np.linspace(.18, 1.04, 25)
    scales = np.geomspace(.0028*w, .035*w, 26)
    best, best_score = None, .36
    for top in upper:
        for bottom in lower:
            for halfway in along[:3]:
                far = _intersection(top, halfway, w, h)
                near = _intersection(bottom, halfway, w, h)
                if not -.15*w < (far[0]+near[0])/2 < 1.15*w or near[1]-far[1] < .35*h:
                    continue
                axes = (far, near, top[1], bottom[1])
                score, ratio, scale, _ = _circle_hypotheses(*axes, ratios, scales, distance)
                if score > best_score:
                    best, best_score = (axes, ratio, scale), score
    if best is None:
        return None
    axes, ratio, scale = best
    refined = _circle_hypotheses(*axes, ratio + np.linspace(-.032, .032, 15),
                                 scale * np.linspace(.92, 1.08, 17), distance)
    return refined[-1]


def _fit(matrix, evidence):
    """Snap the proposal to nearby painted lines, requiring support from distinct markings."""
    _, _, dist, labels, nearest = evidence
    h, w = dist.shape
    if matrix is None or len(nearest) < 80:
        return None
    for radius in (8., 5., 3., 2.5):
        points = project(MARKS, matrix)
        valid = ((points[:, 0] >= 1) & (points[:, 0] < w-1) &
                 (points[:, 1] >= 1) & (points[:, 1] < h-1))
        ids = np.flatnonzero(valid)
        if len(ids) < 30:
            return None
        xx, yy = np.rint(points[ids]).astype(int).T
        close = dist[yy, xx] <= radius
        selected = ids[close]
        if len(selected) < 30:
            return None
        world = MARKS[selected]
        image = nearest[labels[yy[close], xx[close]]]
        support = len(selected)/len(ids)
        if np.ptp(image[:, 0]) < w*.18 or np.ptp(image[:, 1]) < h*.13:
            return None
        if radius == 2.5:
            # A touchline or an isolated box edge alone cannot locate this camera.
            groups = np.bincount(LINE_IDS[selected], minlength=20)
            corners = project(CORNERS, matrix)
            if (support < .50 or (groups >= 5).sum() < 3 or
                    not cv2.isContourConvex(corners) or cv2.contourArea(corners, oriented=True) < .15*w*h or
                    min(corners[1,0]-corners[0,0], corners[2,0]-corners[3,0]) < .20*w or
                    min(corners[3,1]-corners[0,1], corners[2,1]-corners[1,1]) < .12*h):
                return None
            return matrix
        fitted, _ = cv2.findHomography(world, image, 0)
        if fitted is None:
            return None
        matrix = fitted
    return None


def _box_seed(lines, evidence):
    """Initialize from the four box corners and validate against the other markings."""
    across, along = lines
    h, w = evidence.mask.shape
    best, best_score = None, .62
    for upper in across[:7]:
        for lower in across[:7]:
            if lower[0]-upper[0] < .10*h:
                continue
            for left in along[:5]:
                for right in along[:5]:
                    if not .045*w < right[0]-left[0] < .58*w:
                        continue
                    pixels = np.float32([_intersection(a,b,w,h) for a,b in
                                         ((upper,left),(upper,right),(lower,right),(lower,left))])
                    if (not cv2.isContourConvex(pixels) or cv2.contourArea(pixels) < .014*w*h or
                            np.any(pixels < [-.35*w,-.3*h]) or np.any(pixels > [1.35*w,1.3*h])):
                        continue
                    for x0 in (0, 88.5):
                        world = np.float32([[x0,13.84],[x0+16.5,13.84],
                                            [x0+16.5,54.16],[x0,54.16]])
                        matrix = cv2.getPerspectiveTransform(world, pixels)
                        # Validate independent lines, outside the four used to construct the box.
                        start = 4 if x0 == 0 else 12
                        extra = MARKS[(LINE_IDS < start) | (LINE_IDS > start+3)]
                        pts = project(extra, matrix)
                        inside = (pts[:,0]>=1)&(pts[:,0]<w-1)&(pts[:,1]>=1)&(pts[:,1]<h-1)
                        if inside.sum() < 42:
                            continue
                        xx, yy = np.rint(pts[inside]).astype(int).T
                        score = np.mean(evidence.distance[yy, xx] < 2.5)
                        if score > best_score:
                            best, best_score = matrix, score
    return best


def _motion(old, new, features):
    if features is None or len(features) < 8:
        return None
    next_pts, ok, _ = cv2.calcOpticalFlowPyrLK(old, new, features, None, winSize=(25,25))
    if next_pts is None:
        return None
    back, good, _ = cv2.calcOpticalFlowPyrLK(new, old, next_pts, None, winSize=(25,25))
    if back is None:
        return None
    keep = (ok.ravel() != 0) & (good.ravel() != 0) & (np.linalg.norm(back-features, axis=2).ravel() < 1.5)
    a, b = features[keep], next_pts[keep]
    if len(a) < 8:
        return None
    matrix, inliers = cv2.findHomography(a, b, cv2.RANSAC, 1.8, maxIters=500)
    if matrix is None or inliers.sum() < max(8, .55*len(a)):
        return None
    spread = np.ptp(a[inliers.ravel() != 0, 0], axis=0)
    if min(spread / [old.shape[1], old.shape[0]]) < .18:
        return None
    return matrix


class PitchCamera:
    def __init__(self):
        self.gray = self.features = self.matrix = None

    def update(self, frame, boxes):
        height, width = frame.shape[:2]
        w = min(768, width)
        h = max(1, round(height * w / width))
        image = cv2.resize(frame, (w,h), interpolation=cv2.INTER_AREA)
        boxes = [
            (round(x*w/width),round(y*h/height),round(r*w/width),round(b*h/height)) for x,y,r,b in boxes]
        evidence = _evidence(image, boxes)
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        same_size = self.gray is not None and self.gray.shape == gray.shape
        motion = _motion(self.gray, gray, self.features) if same_size else None
        cut = self.gray is not None and (not same_size or
              (motion is None and cv2.absdiff(self.gray, gray).mean() > 18))
        proposal = self.matrix
        if motion is not None and proposal is not None:
            proposal = motion @ proposal
        matrix = _fit(None if cut else proposal, evidence)
        if matrix is None and len(evidence.nearest) > 80:
            lines = _segments(evidence.mask)
            matrix = _fit(_centre_seed(lines, evidence.distance), evidence)
            if matrix is None:
                matrix = _fit(_box_seed(lines, evidence), evidence)
        if matrix is not None and self.matrix is not None and motion is None:
            samples = np.float32([[.25*w,.5*h],[.75*w,.75*h]])
            displaced = project(samples, matrix @ np.linalg.inv(self.matrix))
            cut |= np.max(np.linalg.norm(displaced-samples, axis=1)) > .13*w
        self.features = cv2.goodFeaturesToTrack(gray, 160, .008, 5, mask=evidence.region)
        self.gray, self.matrix = gray, matrix
        if matrix is None:
            return None, cut
        # Interpolate the projected field corners between sampled camera poses.
        return project(CORNERS, matrix) / [w,h], cut
