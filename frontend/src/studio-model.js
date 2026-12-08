export const length = 105;
export const width = 68;
export const maxPhases = 64;

export const formations = {
  '4-3-3': [[2, 4, 5, 3], [6, 8, 10], [11, 9, 7]],
  '4-4-2': [[2, 4, 5, 3], [7, 6, 8, 11], [9, 10]],
  '4-2-3-1': [[2, 4, 5, 3], [6, 8], [7, 10, 11], [9]],
  '3-5-2': [[4, 5, 3], [2, 6, 8, 10, 7], [9, 11]],
  '5-3-2': [[2, 4, 5, 3, 7], [6, 8, 10], [9, 11]],
  '3-4-3': [[4, 5, 3], [2, 6, 8, 10], [7, 9, 11]],
};

const shots = { upper: 31.2, middle: 34, lower: 36.8 };
export const shirt = id => (id.startsWith('A') ? 'Biru ' : 'Merah ') + id.slice(1);
export const blankPhase = () => ({ runs: [], passTo: null, shot: null });
export const hasAction = phase => Boolean(phase.runs.length || phase.passTo || phase.shot);
const point = p => ({ x: p.x, y: p.y });
const locate = (players, id) => players.find(p => p.id === id);

export function pitchPoint(x, y) {
  const bound = (v, max) => Math.round(Math.max(0, Math.min(max, v)) * 10) / 10;
  return { x: bound(x, length), y: bound(y, width) };
}

export function lineup(team, formation) {
  const rows = formations[formation];
  const mirror = x => team === 'A' ? x : length - x;
  const players = [{ id: team + '1', x: mirror(4), y: 34 }];
  rows.forEach((row, i) => {
    const x = mirror(19 + 50 * i / (rows.length - 1));
    row.forEach((number, j) => players.push({
      id: team + number, ...pitchPoint(x, width * (j + 1) / (row.length + 1)),
    }));
  });
  return players;
}

export function newTactic(attack = '4-3-3', defence = '4-4-2') {
  const players = [...lineup('A', attack), ...lineup('B', defence)];
  return {
    version: 1, name: 'Taktik baru', formations: { A: attack, B: defence }, players,
    ball: { ...point(locate(players, 'A8')), owner: 'A8' }, interceptions: false,
    phases: [blankPhase()],
  };
}

export function openingPlay() {
  return {
    ...newTactic(), name: 'Kombinasi sayap kiri', phases: [
      { runs: [{ player: 'A11', x: 76, y: 10 }], passTo: 'A11', shot: null },
      { runs: [{ player: 'A9', x: 87, y: 33 }], passTo: 'A9', shot: null },
      { runs: [], passTo: null, shot: 'lower' },
    ],
  };
}

export function startingScene(plan) {
  const holder = locate(plan.players, plan.ball?.owner);
  const ball = holder ? { ...point(holder), owner: holder.id } : plan.ball;
  return { players: plan.players, ball };
}

export function repairActions(plan) {
  const ids = new Set(plan.players.map(p => p.id));
  if (plan.ball?.owner && !ids.has(plan.ball.owner)) plan.ball.owner = null;
  let owner = plan.ball?.owner;
  for (const phase of plan.phases) {
    phase.runs = phase.runs.filter(run => ids.has(run.player));
    if (!owner || !ids.has(phase.passTo) || phase.passTo[0] !== owner[0] || phase.passTo === owner) phase.passTo = null;
    if (!owner) phase.shot = null;
    owner = phase.passTo || owner;
  }
}

function validPoint(p) {
  return p && Number.isFinite(p.x) && p.x >= 0 && p.x <= length &&
    Number.isFinite(p.y) && p.y >= 0 && p.y <= width;
}

// Rebuild imported objects so stored files and browser edits use the same bounded format.
export function readTactic(data) {
  function requireValue(ok, message) {
    if (!ok) throw new Error(message);
  }
  requireValue(data?.version === 1, 'Versi berkas taktik tidak dikenali.');
  requireValue(typeof data.name === 'string' && data.name.length <= 80, 'Nama taktik tidak valid.');
  const shape = {};
  for (const side of ['A', 'B']) {
    const value = data.formations?.[side];
    requireValue(value === 'custom' || (typeof value === 'string' && Object.hasOwn(formations, value)), 'Formasi tidak dikenali.');
    shape[side] = value;
  }
  requireValue(Array.isArray(data.players) && data.players.length <= 22, 'Daftar pemain tidak valid.');
  const ids = new Set();
  const players = data.players.map(p => {
    requireValue(validPoint(p) && typeof p.id === 'string' && /^[AB](?:[1-9]|10|11)$/.test(p.id) && !ids.has(p.id),
      'Nomor atau posisi pemain tidak valid.');
    ids.add(p.id);
    return { id: p.id, ...point(p) };
  });
  const b = data.ball;
  requireValue(b === null || (validPoint(b) && (b.owner === null || ids.has(b.owner))), 'Posisi atau pemilik bola tidak valid.');
  const ball = b && { ...point(b.owner ? locate(players, b.owner) : b), owner: b.owner };
  requireValue(typeof data.interceptions === 'boolean', 'Pengaturan intersep tidak valid.');
  requireValue(Array.isArray(data.phases) && data.phases.length > 0 && data.phases.length <= maxPhases, 'Jumlah fase tidak valid.');
  let owner = ball?.owner;
  const phases = data.phases.map((phase, i) => {
    requireValue(Array.isArray(phase?.runs) && phase.runs.length <= players.length, 'Daftar lari tidak valid.');
    const runners = new Set();
    const runs = phase.runs.map(run => {
      requireValue(validPoint(run) && ids.has(run.player) && !runners.has(run.player), 'Tujuan lari atau pemain tidak valid.');
      runners.add(run.player);
      return { player: run.player, ...point(run) };
    });
    const { passTo, shot } = phase;
    requireValue(passTo === null || (owner && ids.has(passTo) && passTo[0] === owner[0] && passTo !== owner),
      'Urutan pengumpan dan penerima tidak tersambung.');
    requireValue(shot === null || (owner && passTo === null && i === data.phases.length - 1 && typeof shot === 'string' && Object.hasOwn(shots, shot)),
      'Tembakan harus menjadi aksi bola pada fase terakhir.');
    owner = passTo || owner;
    return { runs, passTo, shot };
  });
  return { version: 1, name: data.name.trim(), formations: shape, players, ball, interceptions: data.interceptions, phases };
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

export function interpolate(start, end, t) {
  if (t <= 0) return start;
  if (t >= 1) return end;
  const players = start.players.map((p, i) => ({ id: p.id, ...lerp(p, end.players[i], t) }));
  const ball = start.ball && end.ball && {
    ...lerp(start.ball, end.ball, t), owner: start.ball.owner === end.ball.owner ? start.ball.owner : null,
  };
  return { players, ball };
}

// Earliest time the rolling ball enters a moving opponent's 1.5-metre reach.
function interception(start, end) {
  let first = null;
  start.players.forEach((p, i) => {
    if (p.id[0] === start.ball.owner[0]) return;
    const rx = start.ball.x - p.x, ry = start.ball.y - p.y;
    const vx = end.ball.x - end.players[i].x - rx, vy = end.ball.y - end.players[i].y - ry;
    const a = vx * vx + vy * vy, b = rx * vx + ry * vy, c = rx * rx + ry * ry - 1.5 ** 2;
    const discriminant = b * b - a * c;
    if (c > 0 && (a === 0 || discriminant < 0)) return;
    const t = c <= 0 ? 0 : (-b - Math.sqrt(discriminant)) / a;
    if (t >= 0 && t <= 1 && (!first || t < first.t)) first = { id: p.id, t };
  });
  return first;
}

export function compilePlay(plan, checkPasses = plan.interceptions) {
  let start = startingScene(plan), time = 0;
  const segments = [];
  for (const [index, phase] of plan.phases.entries()) {
    const players = start.players.map(p => {
      const run = phase.runs.find(r => r.player === p.id);
      return run ? { id: p.id, ...point(run) } : p;
    });
    const owner = phase.passTo || start.ball?.owner;
    const holder = locate(players, owner);
    let ball = holder ? { ...point(holder), owner } : start.ball;
    if (phase.shot) ball = { x: owner[0] === 'A' ? length : 0, y: shots[phase.shot], owner: null };
    let end = { players, ball };
    const travel = Math.max(0, ...players.map((p, i) => distance(start.players[i], p) / 7),
      ball && start.ball ? distance(start.ball, ball) / 16 : 0);
    let duration = hasAction(phase) ? Math.max(1, Math.min(6, travel)) : 0;
    const hit = checkPasses && phase.passTo ? interception(start, end) : null;
    if (hit) {
      end = interpolate(start, end, hit.t);
      end = { players: end.players, ball: { ...point(locate(end.players, hit.id)), owner: hit.id } };
      duration = Math.max(.15, duration * hit.t);
    }
    segments.push({ index, start, end, time, duration, hit });
    time += duration;
    if (hit) break;
    start = end;
  }
  return { segments, duration: time };
}

export function frameAt(play, seconds) {
  const segment = play.segments.find(s => seconds < s.time + s.duration) || play.segments.at(-1);
  const t = segment.duration ? (seconds - segment.time) / segment.duration : 1;
  return { segment, scene: interpolate(segment.start, segment.end, t) };
}

export const lessons = [
  { name: 'Di belakang pertahanan', passer: 55, receiver: 84, defender: 73, involved: true },
  { name: 'Sejajar dengan bek', passer: 59, receiver: 76, defender: 76, involved: true },
  { name: 'Umpan tarik', passer: 89, receiver: 83, defender: 72, involved: true },
  { name: 'Berangkat dari area sendiri', passer: 32, receiver: 50, defender: 45, involved: true },
  { name: 'Penyerang pasif', passer: 61, receiver: 88, defender: 76, involved: false },
];

export function teachingPlay(index) {
  const lesson = lessons[index];
  return {
    version: 1, name: lesson.name, formations: { A: 'custom', B: 'custom' }, interceptions: false,
    players: [
      { id: 'A8', x: lesson.passer, y: 47 }, { id: 'A9', x: lesson.receiver, y: 22 },
      { id: 'A7', x: Math.min(lesson.defender - 6, lesson.passer), y: 11 },
      { id: 'B1', x: 101, y: 34 }, { id: 'B4', x: lesson.defender, y: 33 },
      { id: 'B5', x: lesson.defender - 9, y: 16 },
    ],
    ball: { owner: 'A8', x: lesson.passer, y: 47 },
    phases: [teachingPhase(lesson.receiver, lesson.involved)],
  };
}

export function teachingPhase(receiverX, involved) {
  return {
    runs: involved ? [{ player: 'A9', ...pitchPoint(receiverX + 7, 26) }] : [],
    passTo: involved ? 'A9' : 'A7', shot: null,
  };
}

export function secondLast(players) {
  return players.filter(p => p.id[0] === 'B').map(p => p.x).sort((a, b) => b - a)[1];
}

export function offsideAtKick(scene, involved) {
  const x = locate(scene.players, 'A9').x, line = secondLast(scene.players);
  let reason;
  if (x <= length / 2) reason = 'Saat umpan dilepas, Biru 9 masih berada di area sendiri atau tepat di garis tengah.';
  else if (x <= scene.ball.x) reason = 'Saat umpan dilepas, Biru 9 sejajar dengan bola atau berada di belakangnya.';
  else if (x <= line) reason = 'Saat umpan dilepas, Biru 9 sejajar dengan lawan kedua terakhir atau berada di belakangnya.';
  else if (!involved) reason = 'Biru 9 berada dalam posisi offside, tetapi membiarkan bola lewat tanpa mengganggu lawan. Umpan ditujukan ke Biru 7.';
  else return { offence: true, reason: 'Saat bola dilepas, Biru 9 sudah melewati bola dan lawan kedua terakhir di area lawan, lalu memainkan umpan.' };
  return { offence: false, reason };
}
