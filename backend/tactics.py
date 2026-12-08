"""Tactical estimates from observed contacts and calibrated pitch positions."""
from collections import Counter, defaultdict, deque
import math


TEAMS = ('A', 'B')
ROWS, COLS = 8, 12
# Distances use the width of the schematic pitch as one unit.
HEIGHT_TO_WIDTH = 68 / 105
PRESSURE_RADIUS = 0.075


def grids():
    return {team: [[0] * COLS for _ in range(ROWS)] for team in TEAMS}


def record_position(grid, x, y):
    grid[min(ROWS - 1, max(0, int(y * ROWS)))][min(COLS - 1, max(0, int(x * COLS)))] += 1


def distance(a, b):
    return math.hypot(a[3] - b[3], (a[4] - b[4]) * HEIGHT_TO_WIDTH)


class Possession:
    def __init__(self, fps):
        self.max_missing = max(.85, 1.1 / fps)
        self.contact_gap = max(.16, 1.1 / fps)
        self.edges = {team: Counter() for team in TEAMS}
        self.contacts = {team: defaultdict(lambda: [0., 0., 0]) for team in TEAMS}
        self.passes = {team: [] for team in TEAMS}
        self.recoveries = Counter()
        self.events = deque(maxlen=25)
        self.reset()

    def reset(self):
        self.candidate = self.last = None
        self.last_ball = self.contact_time = -math.inf

    def update(self, frame, carrier, ball, visible, changed):
        t = frame['t']
        if changed or t - self.last_ball > self.max_missing:
            self.reset()
        if ball:
            self.last_ball = t
        if carrier is None:
            return False
        key = carrier[2], carrier[0]
        if key != self.candidate or t - self.contact_time > self.contact_gap:
            self.candidate = key
            self.since = t
            self.receive_clock = frame['video_t']
            self.receiver = carrier
            self.contact_time = t
            return False
        self.contact_time = t
        if self.last and self.last != key and self.since - self.release_time <= 2.8:
            self.transfer(key, visible, frame['mapping'] == 'pitch')
        self.last, self.release_time = key, t
        self.release_clock = frame['video_t']
        self.sender, self.last_visible = carrier, visible
        return True

    def transfer(self, key, visible, calibrated):
        team, tid = key
        old_team, old_id = self.last
        flight = max(0., self.since - self.release_time)
        travel = distance(self.sender, self.receiver) * (105 if calibrated else 55)
        if travel > 5 + 44*flight:
            return
        if team != old_team:
            self.recoveries[team] += 1
            self.events.append({'t': round(self.since, 2), 'from': old_team, 'to': team})
            return
        # If neither player was seen alongside the other, a new ID may be the
        # same dribbler. Require a movement too fast for that explanation.
        together = old_id in visible or tid in self.last_visible
        if travel < 1.5 or (not together and travel < 2.5 + 9*flight):
            return
        self.passes[team].append({'t': round(self.since, 3), 'start': round(self.release_time, 3),
                                  'video_t': round(self.receive_clock, 3), 'video_start': round(self.release_clock, 3),
                                  'mapped': calibrated})
        if calibrated:
            self.edges[team][old_id, tid] += 1
            for player in (self.sender, self.receiver):
                values = self.contacts[team][player[0]]
                values[0] += player[3]
                values[1] += player[4]
                values[2] += 1


def node(tid, totals):
    sx, sy, n = totals[tid]
    return {'id': tid, 'x': round(sx/n, 4), 'y': round(sy/n, 4), 'n': n}


def report_text(heat, pressure, possession, frames, tagged, confirmed, calibrated):
    if not tagged:
        return ['Belum ada posisi pemain dengan tim teridentifikasi untuk menyusun laporan taktis.']
    report = [f'Pemain dengan tim teridentifikasi terlihat pada {tagged} dari {frames} frame. '
              f'Garis lapangan dapat dicocokkan pada {calibrated} frame untuk peta posisi.']
    for team in TEAMS:
        thirds = [sum(sum(row[i:i + 4]) for row in heat[team]) for i in (0, 4, 8)]
        total = sum(thirds)
        if total:
            zones = ['kiri', 'tengah', 'kanan']
            zone = ' dan '.join(zones[i] for i, value in enumerate(thirds) if value == max(thirds))
            if thirds.count(max(thirds)) == 1:
                report.append(f'Dari seluruh posisi Tim {team} yang terekam, {max(thirds)/total:.0%} '
                              f'berada di sepertiga {zone} lapangan, zona yang paling sering ditempati.')
            else:
                report.append(f'Zona {zone} lapangan sama seringnya ditempati Tim {team}, '
                              f'masing-masing {max(thirds)/total:.0%} dari posisi yang terekam.')
    if confirmed:
        pressure_frames = {team: sum(map(sum, pressure[team])) for team in TEAMS}
        report.append(f'Pembawa bola terindikasi pada {confirmed} frame. Lawan berada dekat pembawa bola '
                      f'pada {pressure_frames["A"]} frame untuk tekanan Tim A dan {pressure_frames["B"]} untuk Tim B.')
        report.append(f'Tim A diperkirakan merebut penguasaan {possession.recoveries["A"]} kali '
                      f'dan Tim B {possession.recoveries["B"]} kali. '
                      'Umpan dan transisi diperkirakan dari pergantian pembawa bola. Bola yang terlewat atau ID yang berganti memengaruhi hitungan.')
    else:
        report.append('Belum ada rangkaian deteksi bola di dekat pemain yang cukup stabil untuk menilai tekanan, transisi, atau umpan.')
    return report


def compute_tactics(frames, fps):
    """Aggregate every frame without retaining the full match in memory."""
    heat, pressure = grids(), grids()
    totals = {team: defaultdict(lambda: [0.0, 0.0, 0]) for team in TEAMS}
    formation_ids = {team: [] for team in TEAMS}
    best_lineup = {team: (0, 0) for team in TEAMS}
    possession = Possession(fps)
    previous_mapping = None
    count = tagged = confirmed = calibrated = observed_ball = 0
    for frame in frames:
        count += 1
        players = [p for p in frame['p'] if p[1] in ('player', 'goalkeeper', 'person')]
        ball = next((p for p in frame['p'] if p[1] in ('ball', 'sports ball')), None)
        mapped = frame['mapping'] == 'pitch'
        calibrated += mapped
        observed_ball += ball is not None
        lineup = {team: [] for team in TEAMS}
        for tid, _, team, x, y in players:
            if team not in totals:
                continue
            lineup[team].append(tid)
            if not mapped:
                continue
            record_position(heat[team], x, y)
            aggregate = totals[team][tid]
            aggregate[0] += x
            aggregate[1] += y
            aggregate[2] += 1
        if any(lineup.values()):
            tagged += 1
        # Select IDs seen together; fragments from different periods cannot fill
        # multiple positions in the same representative formation.
        for team, ids in lineup.items() if mapped else ():
            ids = sorted(ids, key=lambda tid: totals[team][tid][2], reverse=True)[:11]
            score = len(ids), sum(totals[team][tid][2] for tid in ids)
            if score > best_lineup[team]:
                formation_ids[team], best_lineup[team] = ids, score
        carrier = next((p for p in players if p[0] == frame['carrier']), None)
        mapping = frame.get('mapping')
        changed = previous_mapping is not None and previous_mapping != mapping
        previous_mapping = mapping
        if possession.update(frame, carrier, ball, {p[0] for p in players}, changed or frame['cut']):
            confirmed += 1
            opponent = 'A' if carrier[2] == 'B' else 'B'
            if mapped and any(p[2] == opponent and distance(carrier, p) <= PRESSURE_RADIUS for p in players):
                record_position(pressure[opponent], carrier[3], carrier[4])
    formation, network = {}, {}
    for team in TEAMS:
        formation[team] = [node(tid, totals[team]) for tid in formation_ids[team]]
        edges = possession.edges[team]
        involved = sorted({tid for pair in edges for tid in pair})
        network[team] = {
            'nodes': [node(tid, possession.contacts[team]) for tid in involved],
            'edges': [{'source': a, 'target': b, 'count': n} for (a, b), n in edges.most_common()],
            'total': len(possession.passes[team]), 'mapped': sum(edges.values()), 'events': possession.passes[team],
        }
    transitions = {team: possession.recoveries[team] for team in TEAMS}
    transitions['events'] = list(possession.events)
    return {'heat': heat, 'pressure': pressure, 'transitions': transitions, 'network': network,
            'formation': formation, 'ball_frames': observed_ball,
            'report': report_text(heat, pressure, possession, count, tagged, confirmed, calibrated)}
