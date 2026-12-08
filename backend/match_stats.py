import math

import cv2
import numpy as np


class MatchStats:
    def __init__(self):
        self.palette = None
        self.samples = []
        self.frames = 0
        self.control = [0, 0]
        self.identities = {}

    @staticmethod
    def jersey(image, box):
        _, left, top, right, bottom, _ = box
        w, h = right - left, bottom - top
        crop = image[max(0, top + h // 5):top + h // 2,
                     max(0, left + w // 4):right - w // 4]
        if not crop.size:
            return None
        lab = cv2.cvtColor(crop, cv2.COLOR_BGR2LAB)
        return np.median(lab.reshape(-1, 3), axis=0).astype(np.float32)

    def observe(self, image, boxes, ids, classes):
        self.frames += 1
        colors = {}
        balls = []
        for i, box in enumerate(boxes):
            cls, x, y, r, b, score = box
            role = classes[cls]
            self.identities[ids[i]] = role
            if role in ('player', 'person'):
                color = self.jersey(image, box)
                if color is not None:
                    colors[i] = color
            elif role in ('ball', 'sports ball'):
                balls.append((score, (x + r) / 2, (y + b) / 2))
        if self.palette is None:
            self.samples.extend(colors.values())
            self.samples = self.samples[-100:]
            if len(self.samples) >= 6:
                samples = np.asarray(self.samples)
                _, labels, centers = cv2.kmeans(samples, 2, None,
                    (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_MAX_ITER, 20, 1),
                    3, cv2.KMEANS_PP_CENTERS)
                if min(np.bincount(labels.ravel(), minlength=2)) >= 2 and np.linalg.norm(centers[0]-centers[1]) > 24:
                    self.palette = sorted(centers, key=lambda center: tuple(center))
        teams = {}
        if self.palette is not None:
            for i, color in colors.items():
                distances = np.linalg.norm(self.palette - color, axis=1)
                if min(distances) < 65 and abs(distances[0] - distances[1]) > 6:
                    teams[i] = int(np.argmin(distances))
        if balls and teams:
            _, bx, by = max(balls)
            candidates = []
            for i in teams:
                _, x, y, r, b, _ = boxes[i]
                distance = math.hypot(bx - (x + r)/2, by - b)
                if distance <= max(10, (b-y)*0.8):
                    candidates.append((distance, teams[i]))
            if candidates:
                self.control[min(candidates)[1]] += 1
        return teams

    def summary(self, fps):
        known = sum(self.control)
        return dict(frames=self.frames, seconds=round(self.frames/fps, 1),
                    control=self.control, coverage=round(100*known/self.frames, 1),
                    share=round(100*self.control[0]/known) if known else None,
                    counts={role: list(self.identities.values()).count(role)
                            for role in set(self.identities.values())})
