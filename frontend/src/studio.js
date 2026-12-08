import {
  blankPhase, compilePlay, formations, frameAt, hasAction, lessons, lineup, maxPhases,
  newTactic, offsideAtKick, openingPlay, pitchPoint, readTactic, repairActions, shirt, startingScene, teachingPhase, teachingPlay,
} from './studio-model.js';
import { drawBoard, drawFormation, playerAt, pointerPoint } from './studio-pitch.js';
import { tacticPresets, copyPreset } from './studio-presets.js';

const $ = id => document.getElementById(id);
const studio = $('studio'), canvas = $('play-pitch');
const all = selector => [...studio.querySelectorAll(selector)];
const shotNames = { upper: 'sisi atas', middle: 'tengah', lower: 'sisi bawah' };
const formatTime = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
const shapeName = name => name === 'custom' ? 'Kustom' : name;

let plan = openingPlay(), phaseIndex = 0, tool = 'move', selected = 'A8';
let mode = 'plan', lessonIndex = 0, lesson = teachingPlay(0), involved = lessons[0].involved;
let quizIndex = 0, quiz = teachingPlay(0), score = 0, answer = null;
let nominal, simulation, time = 0, preview = false, playing = false, raf = 0, lastTick = 0;
let drag = null, cursor = null, dirty = false, savedRecord = null;

function currentPlan() {
  if (mode === 'lesson') return lesson;
  if (mode === 'quiz') return quiz;
  return plan;
}

function segment() { return nominal.segments[mode === 'plan' ? phaseIndex : 0]; }
function phase() { return plan.phases[phaseIndex]; }
function tell(text) { $('studio-message').textContent = text; }
function stop() { cancelAnimationFrame(raf); playing = false; }

function editPreview() {
  if (preview && mode === 'plan') phaseIndex = frameAt(simulation, time).segment.index;
  stop(); preview = false; cursor = null;
}

function options(select, choices, value) {
  select.replaceChildren(...choices.map(([v, text]) => new Option(text, v)));
  select.value = value ?? '';
}

function button(label, onClick) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = label; b.addEventListener('click', onClick);
  return b;
}

function rebuild() {
  stop(); preview = false; drag = null; cursor = null;
  nominal = compilePlay(currentPlan(), false);
  simulation = currentPlan().interceptions ? compilePlay(currentPlan(), true) : nominal;
  time = Math.min(segment().time, simulation.duration);
  if (!currentPlan().players.some(p => p.id === selected)) selected = currentPlan().players[0]?.id ?? null;
  render();
}

function changed(message = '') {
  dirty = true;
  repairActions(plan);
  plan.ball = startingScene(plan).ball;
  tell(message); rebuild();
}

function phaseActions(action, s) {
  const rows = action.runs.map(run => ({
    text: shirt(run.player) + ' berlari ke (' + run.x + ', ' + run.y + ') m',
    remove: () => { action.runs = action.runs.filter(r => r !== run); },
  }));
  if (action.passTo) rows.push({
    text: shirt(s.start.ball.owner) + ' mengumpan ke ' + shirt(action.passTo),
    remove: () => { action.passTo = null; },
  });
  if (action.shot) rows.push({
    text: shirt(s.start.ball.owner) + ' menembak ke ' + shotNames[action.shot] + ' gawang',
    remove: () => { action.shot = null; },
  });
  return rows;
}

function boardView() {
  const frame = preview ? frameAt(simulation, time) : null;
  const s = frame?.segment || segment();
  let scene = frame?.scene || s.start;
  if (drag?.moving && drag.id && (mode === 'lesson' || (tool === 'move' && phaseIndex === 0))) {
    const players = scene.players.map(p => p.id === drag.id ? { id: p.id, ...drag.to } : p);
    scene = startingScene({ players, ball: scene.ball });
  }
  return {
    scene, segment: s, phase: preview ? null : currentPlan().phases[s.index],
    selected: mode === 'quiz' ? 'A9' : selected,
    guideScene: mode === 'plan' && !preview ? scene : s.start,
    guides: $('guides').checked, cursor: drag?.moving && tool === 'run' ? drag.to : cursor,
  };
}

function paint() {
  const view = boardView();
  drawBoard(canvas, view);
  const at = preview ? time : Math.min(segment().time, simulation.duration);
  $('scrub').max = Math.ceil(simulation.duration * 100) / 100 || 1;
  $('scrub').value = simulation.duration && at >= simulation.duration ? $('scrub').max : at;
  $('scrub').disabled = !simulation.duration;
  $('play-clock').textContent = formatTime(at) + ' / ' + formatTime(simulation.duration);
  const s = view.segment;
  let status = 'Fase ' + (s.index + 1) + ' dari ' + currentPlan().phases.length;
  if (mode !== 'plan') status = preview && at > 0 ? 'Sesudah bola dilepas' : 'Saat bola dilepas';
  if (preview && at >= simulation.duration) status = s.hit ? 'Intersep oleh ' + shirt(s.hit.id) + ' di fase ' + (s.index + 1) : status + ' · Selesai';
  if (preview && !playing && at > 0 && at < simulation.duration) status += ' · Dijeda';
  if ($('play-status').textContent !== status) $('play-status').textContent = status;
  $('play').disabled = !simulation.duration;
  $('play-label').textContent = playing ? 'Jeda' : 'Putar';
  $('play').firstElementChild.textContent = playing ? 'Ⅱ' : '▶';
  $('play').setAttribute('aria-label', playing ? 'Jeda animasi' : 'Putar animasi');
}

function boardHelp() {
  if (mode === 'quiz') return 'Nilai Biru 9 pada saat bola dilepas. Putar umpan atau geser waktu untuk meninjau situasi.';
  if (mode === 'lesson') return 'Geser pemain untuk mengubah situasi sebelum umpan. Dengan papan ketik, pilih pemain lalu gunakan tombol panah di lapangan.';
  if (tool === 'ball') return 'Ketuk pemain untuk memberinya bola, atau ketuk rumput untuk meletakkan bola bebas. Dengan papan ketik, bidik memakai panah lalu Enter.';
  if (tool === 'pass') {
    const owner = segment().start.ball?.owner;
    return owner ? 'Umpan dari ' + shirt(owner) + '. Ketuk rekan setim atau gunakan daftar penerima.' :
      'Pilih pemain yang akan menguasai bola pertama, lalu pilih penerima umpannya.';
  }
  if (tool === 'run' || phaseIndex > 0) return 'Pilih pemain lalu ketuk tujuan lari, atau seret pemain ke tujuannya. Dengan papan ketik, bidik memakai panah lalu Enter.';
  return 'Seret pemain untuk mengatur posisi awal. Anda juga bisa memilih pemain, lalu mengetuk tujuan atau memakai tombol panah di lapangan.';
}

function renderPlaybook() {
  const action = phase(), s = segment();
  $('phase-list').replaceChildren(...plan.phases.map((step, i) => {
    const b = button('Fase ' + (i + 1), () => { phaseIndex = i; rebuild(); $('phase-list').children[i].focus(); });
    const detail = document.createElement('strong');
    if (step.shot) detail.textContent = 'Tembakan';
    else if (step.passTo) detail.textContent = 'Ke ' + shirt(step.passTo);
    else detail.textContent = step.runs.length ? step.runs.length + ' lari' : 'Belum ada gerakan';
    b.append(detail);
    b.setAttribute('aria-pressed', String(i === phaseIndex)); return b;
  }));
  $('phase-title').textContent = 'Gerakan fase ' + (phaseIndex + 1);
  const rows = phaseActions(action, s);
  $('empty-phase').hidden = Boolean(rows.length);
  $('phase-actions').replaceChildren(...rows.map(row => {
    const li = document.createElement('li'), text = document.createElement('span');
    text.textContent = row.text;
    const remove = button('Hapus', () => { row.remove(); changed(); });
    remove.setAttribute('aria-label', 'Hapus gerakan: ' + row.text);
    li.append(text, remove); return li;
  }));
  $('remove-phase').disabled = plan.phases.length === 1;
  $('add-phase').disabled = plan.phases.length >= maxPhases;
  $('shot').value = action.shot || '';
  const last = phaseIndex === plan.phases.length - 1;
  $('shot').disabled = !last || !s.start.ball?.owner;
  $('shot-hint').textContent = !last ? 'Pilih fase terakhir untuk menambahkan tembakan.' :
    !s.start.ball?.owner ? 'Berikan bola ke pemain pada posisi awal.' : 'Tembakan menggantikan umpan pada fase ini.';
  $('interceptions').checked = plan.interceptions;
  $('clear-moves').disabled = !plan.phases.some(hasAction) && plan.phases.length === 1;
  $('clear-pitch').disabled = !plan.players.length && !plan.ball;
}

function renderQuiz() {
  const verdict = offsideAtKick(startingScene(quiz), lessons[quizIndex].involved);
  $('quiz-count').textContent = (quizIndex + 1) + ' / ' + lessons.length;
  $('quiz-question').textContent = (lessons[quizIndex].involved ?
    'Biru 8 melepas umpan dan Biru 9 memainkannya.' :
    'Biru 7 menerima umpan. Biru 9 diam dan tidak mengganggu lawan.') + ' Apakah Biru 9 melakukan pelanggaran offside?';
  $('quiz-choices').hidden = answer !== null;
  $('quiz-next').hidden = answer === null;
  const last = quizIndex === lessons.length - 1;
  $('quiz-next').textContent = last ? 'Ulangi kuis' : 'Situasi berikutnya';
  $('quiz-feedback').textContent = answer === null ? '' :
    (answer === verdict.offence ? 'Benar. ' : 'Belum tepat. ') + verdict.reason + ' Skor' + (last ? ' akhir ' : ' ') + score + '/' + (quizIndex + 1) + '.';
}

function render() {
  const planner = mode === 'plan', teaching = mode === 'lesson', s = segment();
  const title = planner ? plan.name || 'Taktik baru' : teaching ? lesson.name : 'Kuis · Situasi ' + (quizIndex + 1);
  $('board-title').textContent = title;
  $('board-help').textContent = boardHelp();
  canvas.dataset.tool = planner ? tool : 'move'; canvas.dataset.locked = mode === 'quiz';
  canvas.setAttribute('aria-label', title + '. Biru menyerang ke kanan.' + (selected ? ' Pilihan: ' + shirt(mode === 'quiz' ? 'A9' : selected) + '.' : ''));
  all('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  for (const id of ['plan-tools', 'playbook', 'library-actions', 'choose-tactic']) $(id).hidden = !planner;
  $('lesson-tools').hidden = !teaching; $('quiz-tools').hidden = mode !== 'quiz';
  $('teaching-source').hidden = planner; $('selection-tools').hidden = mode === 'quiz';
  $('remove-player').hidden = !planner;
  const sorted = [...s.start.players].sort((a,b) => a.id[0].localeCompare(b.id[0]) || Number(a.id.slice(1)) - Number(b.id.slice(1)));
  const roster = sorted.map(p => [p.id, shirt(p.id) + (p.id.slice(1) === '1' ? ' · Kiper' : '')]);
  options($('roster'), roster.length ? roster : [['', 'Belum ada pemain']], selected);
  $('roster').disabled = !roster.length; $('remove-player').disabled = !selected;
  if (planner) {
    for (const side of ['A', 'B']) {
      const count = plan.players.filter(p => p.id[0] === side).length;
      $('formation-' + side).value = plan.formations[side];
      $('count-' + side).textContent = count + '/11';
      drawFormation($('shape-' + side), side, plan.players);
      studio.querySelector('[data-add="' + side + '"]').disabled = count >= 11;
    }
    all('button[data-tool]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tool === tool)));
    $('pass-controls').hidden = tool !== 'pass';
    const owner = s.start.ball?.owner;
    $('pass-controls').firstElementChild.textContent = owner ? 'Penerima umpan' : 'Pengumpan awal';
    const candidates = roster.filter(([id]) => owner ? id[0] === owner[0] && id !== owner : phaseIndex === 0);
    options($('pass-target'), [['', owner ? 'Pilih penerima…' : 'Pilih pengumpan…'], ...candidates], phase().passTo);
    $('pass-target').disabled = !candidates.length;
    renderPlaybook();
  } else if (teaching) {
    $('scenario').value = lessonIndex;
    $('involvement').value = involved ? 'active' : 'passive';
    const verdict = offsideAtKick(s.start, involved);
    $('lesson-verdict').dataset.offence = String(verdict.offence);
    $('lesson-verdict').textContent = verdict.offence ? 'Biru 9 · Offside' : 'Biru 9 · Bebas pelanggaran';
    $('lesson-reason').textContent = verdict.reason;
  } else renderQuiz();
  paint();
}

function setMode(next) {
  mode = next; selected = next === 'plan' ? plan.ball?.owner : 'A9'; tool = 'move'; tell(''); rebuild();
}
all('[data-mode]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
for (const side of ['A', 'B']) {
  const select = $('formation-' + side);
  options(select, [...Object.keys(formations).map(f => [f, f]), ['custom', 'Kustom']], plan.formations[side]);
  select.lastElementChild.disabled = true;
  select.addEventListener('change', () => {
    plan.players = [...plan.players.filter(p => p.id[0] !== side), ...lineup(side, select.value)];
    plan.formations[side] = select.value; phaseIndex = 0; changed();
  });
}
all('[data-add]').forEach(b => b.addEventListener('click', () => {
  const side = b.dataset.add;
  const free = Array.from({ length: 11 }, (_, i) => side + (i + 1)).find(id => !plan.players.some(p => p.id === id));
  if (!free) return;
  const player = lineup(side, '4-3-3').find(p => p.id === free);
  plan.players.push(player); plan.formations[side] = 'custom';
  selected = free; phaseIndex = 0; changed(shirt(free) + ' ditambahkan.');
}));
$('remove-player').addEventListener('click', () => {
  if (!selected) return;
  plan.formations[selected[0]] = 'custom';
  plan.players = plan.players.filter(p => p.id !== selected);
  phaseIndex = 0; changed(shirt(selected) + ' dikeluarkan dari papan.');
});
$('roster').addEventListener('change', e => {
  editPreview(); selected = e.target.value; render();
  canvas.focus({ preventScroll: true });
});
all('button[data-tool]').forEach(b => b.addEventListener('click', () => {
  editPreview(); tool = b.dataset.tool;
  if (tool === 'ball') phaseIndex = 0;
  tell(''); render();
  canvas.focus({ preventScroll: true });
}));

function setBall(at, player) {
  plan.ball = { ...pitchPoint(at.x, at.y), owner: player?.id ?? null };
  if (player) selected = player.id;
  changed(player ? 'Bola pada ' + shirt(player.id) + '.' : 'Bola diletakkan di lapangan.');
}

function setPass(id) {
  const owner = segment().start.ball?.owner;
  if (!owner) {
    if (phaseIndex !== 0) { tell('Pilih fase pertama dan berikan bola ke pengumpan.'); return; }
    const player = plan.players.find(p => p.id === id);
    if (player) setBall(player, player);
    return;
  }
  if (owner === id || owner[0] !== id[0]) { tell('Pilih rekan setim lain sebagai penerima.'); return; }
  phase().passTo = id; phase().shot = null; selected = id; changed();
}
$('pass-target').addEventListener('change', e => { if (e.target.value) setPass(e.target.value); });

function moveTo(id, at) {
  if (!id) return;
  if (mode === 'lesson') {
    Object.assign(lesson.players.find(p => p.id === id), at);
    lesson.phases[0] = teachingPhase(lesson.players.find(p => p.id === 'A9').x, involved);
    rebuild(); return;
  }
  if (tool === 'run' || phaseIndex > 0) {
    const action = phase();
    action.runs = [...action.runs.filter(r => r.player !== id), { player: id, ...at }];
  } else {
    Object.assign(plan.players.find(p => p.id === id), at);
    plan.formations[id[0]] = 'custom';
  }
  changed();
}

canvas.addEventListener('pointerdown', event => {
  if (event.button !== 0 || !event.isPrimary || mode === 'quiz' || drag) return;
  if (preview) { editPreview(); render(); }
  const at = pointerPoint(canvas, event), hit = playerAt(segment().start.players, at, canvas.clientWidth);
  const pickPlayer = mode === 'lesson' || tool === 'move' || tool === 'run';
  if (hit && pickPlayer) selected = hit.id;
  cursor = null;
  drag = { pointer: event.pointerId, id: pickPlayer ? selected : null, hit: hit?.id,
    x: event.clientX, y: event.clientY, to: at, moving: false };
  canvas.setPointerCapture(event.pointerId);
  paint();
});
canvas.addEventListener('pointermove', event => {
  if (event.pointerId !== drag?.pointer) return;
  drag.to = pointerPoint(canvas, event);
  if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) >= 3) drag.moving = true;
  if (drag.moving) paint();
});
canvas.addEventListener('pointerup', event => {
  if (event.pointerId !== drag?.pointer) return;
  const gesture = drag, at = pointerPoint(canvas, event); drag = null;
  canvas.releasePointerCapture(event.pointerId);
  const hit = playerAt(segment().start.players, at, canvas.clientWidth);
  if (mode === 'plan' && tool === 'ball') setBall(hit || at, hit);
  else if (mode === 'plan' && tool === 'pass') {
    if (hit) setPass(hit.id); else tell('Ketuk pemain penerima umpan.');
  } else if (gesture.moving || !gesture.hit) moveTo(gesture.id, at);
  render();
});
canvas.addEventListener('lostpointercapture', () => { if (drag) { drag = null; paint(); } });
canvas.addEventListener('keydown', event => {
  if (mode === 'quiz') return;
  const directions = { ArrowUp: [0,-1], ArrowDown: [0,1], ArrowLeft: [-1,0], ArrowRight: [1,0] };
  if (!Object.hasOwn(directions, event.key) && event.key !== 'Enter') return;
  event.preventDefault();
  if (preview) { editPreview(); render(); }
  const p = segment().start.players.find(v => v.id === selected);
  if (event.key === 'Enter') {
    if (tool === 'pass' && p) setPass(p.id);
    else if (tool === 'ball') {
      const at = cursor || p || { x: 52.5, y: 34 };
      setBall(at, playerAt(segment().start.players, at, canvas.clientWidth));
    } else if (cursor) moveTo(selected, cursor);
    return;
  }
  if (tool === 'pass' || (!p && tool !== 'ball')) return;
  const [dx,dy] = directions[event.key], step = event.shiftKey ? 5 : 1;
  const origin = cursor || (tool === 'ball' ? segment().start.ball : null) || p || { x: 52.5, y: 34 };
  const at = pitchPoint(origin.x + dx * step, origin.y + dy * step);
  if (mode === 'lesson' || (tool === 'move' && phaseIndex === 0)) moveTo(selected, at);
  else { cursor = at; paint(); }
});

$('add-phase').addEventListener('click', () => {
  if (plan.phases.length >= maxPhases) return;
  const end = plan.phases.length - (plan.phases.at(-1).shot ? 1 : 0);
  phaseIndex = Math.min(phaseIndex + 1, end);
  plan.phases.splice(phaseIndex, 0, blankPhase()); tool = 'run'; changed();
});
$('remove-phase').addEventListener('click', () => {
  if (plan.phases.length < 2) return;
  plan.phases.splice(phaseIndex, 1); phaseIndex = Math.min(phaseIndex, plan.phases.length - 1); changed();
});
$('shot').addEventListener('change', e => {
  phase().shot = e.target.value || null;
  if (phase().shot) phase().passTo = null;
  changed();
});
$('clear-moves').addEventListener('click', () => {
  if (!confirm('Hapus semua umpan, lari, dan tembakan pada papan ini? Posisi awal pemain tetap tersimpan di papan.')) return;
  plan.phases = [blankPhase()]; phaseIndex = 0; tool = 'move'; changed('Gerakan dihapus. Formasi siap digunakan kembali.');
});
$('clear-pitch').addEventListener('click', () => {
  if (!confirm('Kosongkan pemain, bola, dan rangkaian pada papan ini? Taktik di pustaka tetap tersimpan.')) return;
  plan.players = []; plan.ball = null; plan.phases = [blankPhase()]; plan.formations = { A: 'custom', B: 'custom' };
  phaseIndex = 0; tool = 'move'; changed('Lapangan kosong. Pilih formasi atau tambahkan pemain.');
});
$('interceptions').addEventListener('change', e => { plan.interceptions = e.target.checked; changed(); });
$('guides').addEventListener('change', paint);

function tick(now) {
  if (!playing) return;
  time = Math.min(simulation.duration, time + (now - lastTick) / 1000 * Number($('speed').value));
  lastTick = now;
  if (time >= simulation.duration) stop();
  paint();
  if (playing) raf = requestAnimationFrame(tick);
}
$('play').addEventListener('click', () => {
  if (playing) { stop(); paint(); return; }
  if (!simulation.duration) return;
  if (!preview) time = segment().time;
  if (time >= simulation.duration) time = 0;
  cursor = null; preview = true; playing = true; lastTick = performance.now();
  paint(); raf = requestAnimationFrame(tick);
});
$('rewind').addEventListener('click', () => {
  if (mode === 'plan') phaseIndex = 0;
  rebuild();
});
$('scrub').addEventListener('input', e => {
  stop(); preview = true; cursor = null; time = Math.min(Number(e.target.value), simulation.duration); paint();
});
document.addEventListener('visibilitychange', () => { if (document.hidden && playing) { stop(); paint(); } });

options($('scenario'), lessons.map((item,i) => [i, item.name]), 0);
function resetLesson(index) {
  lessonIndex = index; lesson = teachingPlay(index); involved = lessons[index].involved;
  selected = 'A9'; rebuild();
}
$('scenario').addEventListener('change', e => resetLesson(Number(e.target.value)));
$('reset-scenario').addEventListener('click', () => resetLesson(lessonIndex));
$('involvement').addEventListener('change', e => {
  involved = e.target.value === 'active';
  lesson.phases[0] = teachingPhase(lesson.players.find(p => p.id === 'A9').x, involved); rebuild();
});
all('[data-answer]').forEach(b => b.addEventListener('click', () => {
  if (answer !== null) return;
  answer = b.dataset.answer === 'true';
  if (answer === offsideAtKick(startingScene(quiz), lessons[quizIndex].involved).offence) score++;
  renderQuiz(); $('quiz-next').focus();
}));
$('quiz-next').addEventListener('click', () => {
  quizIndex = (quizIndex + 1) % lessons.length;
  if (!quizIndex) score = 0;
  quiz = teachingPlay(quizIndex); answer = null; rebuild();
  $('quiz-choices').firstElementChild.focus();
});

const prefix = 'garis-main:studio:' + studio.dataset.user + ':';
const tacticPrefix = prefix + 'tactic:', notesKey = prefix + 'notes';
const dialog = $('library-dialog');
const presetDialog = $('preset-dialog');
let notesDirty = false, importRequest = 0;

function libraryStatus(text) { $('library-status').textContent = text; }
function openTactic(tactic, record = null, picker = dialog) {
  if (dirty && !confirm('Ganti taktik di papan? Perubahan yang belum Anda simpan akan hilang.')) return false;
  plan = tactic; phaseIndex = 0; dirty = false; savedRecord = record; setMode('plan');
  picker.close(); tell('“' + (plan.name || 'Taktik baru') + '” dibuka.');
  return true;
}

let presetGroup = 'attack', presetIndex = 0;
function previewPreset(index) {
  presetIndex = index;
  const { plan: sample, description } = tacticPresets[presetGroup][index];
  const phase = sample.phases[0], segment = compilePlay(sample, false).segments[0];
  const side = presetGroup === 'attack' ? 'A' : 'B';
  $('pattern-name').textContent = sample.name;
  $('pattern-details').textContent = (side === 'A' ? 'Tim biru' : 'Tim merah') + ' · ' + sample.formations[side] + ' · ' + sample.phases.length + ' fase';
  $('pattern-description').textContent = description;
  $('pattern-pitch').setAttribute('aria-label', 'Posisi awal dan gerakan fase pertama untuk ' + sample.name);
  drawBoard($('pattern-pitch'), {
    scene: segment.start, segment, phase, guides: false,
    selected: side === 'B' ? phase.runs.find(r => r.player[0] === side)?.player : sample.ball.owner,
  });
  [...$('pattern-list').children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
}
function showPresetGroup(group, index = 0) {
  presetGroup = group;
  all('[data-group]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.group === group)));
  $('pattern-list').replaceChildren(...tacticPresets[group].map(({ plan: sample }, i) => button(sample.name, () => previewPreset(i))));
  previewPreset(index);
}
$('choose-tactic').addEventListener('click', () => {
  stop(); paint(); presetDialog.showModal(); showPresetGroup(presetGroup, presetIndex);
});
all('[data-group]').forEach(b => b.addEventListener('click', () => showPresetGroup(b.dataset.group)));
$('close-presets').addEventListener('click', () => presetDialog.close());
$('apply-preset').addEventListener('click', () => openTactic(copyPreset(presetGroup, presetIndex), null, presetDialog));
$('new-tactic').addEventListener('click', () => openTactic(newTactic(), null, presetDialog));

function listSaved() {
  const list = $('saved-tactics'); list.replaceChildren();
  try {
    const names = Object.keys(localStorage).filter(key => key.startsWith(tacticPrefix))
      .map(key => key.slice(tacticPrefix.length)).sort((a,b) => a.localeCompare(b, 'id'));
    $('empty-library').hidden = names.length > 0;
    for (const name of names) {
      const li = document.createElement('li'), label = document.createElement('span');
      label.textContent = name;
      const load = button('Buka', () => {
        try {
          const key = tacticPrefix + name, raw = localStorage.getItem(key);
          const tactic = readTactic(JSON.parse(raw));
          openTactic(tactic, { key, raw });
        } catch { libraryStatus('Taktik tersimpan tidak dapat dibuka. Coba impor salinan JSON.'); }
      });
      load.setAttribute('aria-label', 'Buka taktik ' + name);
      li.append(label, load); list.append(li);
    }
  } catch {
    $('empty-library').hidden = true;
    libraryStatus('Penyimpanan peramban tidak tersedia. Anda dapat memakai ekspor dan impor JSON.');
  }
}

function openLibrary(focusName) {
  stop(); paint(); libraryStatus(''); $('tactic-name').value = plan.name;
  listSaved(); dialog.showModal();
  if (focusName) { $('tactic-name').focus(); $('tactic-name').select(); }
}
$('open-library').addEventListener('click', () => openLibrary(false));
$('open-save').addEventListener('click', () => openLibrary(true));
$('close-library').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => { importRequest++; });
$('save-form').addEventListener('submit', event => {
  event.preventDefault();
  const name = $('tactic-name').value.trim();
  if (!name) { libraryStatus('Isi nama taktik terlebih dahulu.'); $('tactic-name').focus(); return; }
  const key = tacticPrefix + name, raw = JSON.stringify({ ...plan, name });
  try {
    const previous = localStorage.getItem(key);
    if (previous !== null && previous !== raw && (savedRecord?.key !== key || savedRecord.raw !== previous) &&
        !confirm('Timpa taktik tersimpan “' + name + '” dengan isi papan ini?')) return;
    localStorage.setItem(key, raw);
    plan.name = name; dirty = false; savedRecord = { key, raw };
    dialog.close(); render(); tell('“' + name + '” tersimpan di pustaka peramban ini.');
  } catch { libraryStatus('Taktik belum tersimpan. Periksa ruang penyimpanan atau ekspor JSON untuk membuat cadangan.'); }
});

function download(blob, name, extension) {
  const link = document.createElement('a'), url = URL.createObjectURL(blob);
  link.download = (name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'Taktik') + '.' + extension;
  link.href = url; document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
$('export-json').addEventListener('click', () => {
  const name = $('tactic-name').value.trim() || plan.name || 'Taktik';
  download(new Blob([JSON.stringify({ ...plan, name }, null, 2)], { type: 'application/json' }), name, 'json');
  libraryStatus('Berkas JSON siap diunduh.');
});
$('import-json').addEventListener('click', () => $('json-file').click());
$('json-file').addEventListener('change', async event => {
  const file = event.target.files[0], request = ++importRequest;
  event.target.value = '';
  if (!file) return;
  try {
    if (file.size > 1024 * 1024) throw new Error('Ukuran berkas JSON maksimal 1 MB.');
    const tactic = readTactic(JSON.parse(await file.text()));
    if (request !== importRequest) return;
    if (openTactic(tactic)) { dirty = true; tell('Taktik diimpor. Pilih Simpan taktik untuk menambahkannya ke pustaka.'); }
  } catch (error) {
    if (request === importRequest) libraryStatus(error instanceof SyntaxError ? 'Isi berkas bukan JSON yang valid.' : error.message);
  }
});

function loadNotes() {
  try { $('coach-notes').value = localStorage.getItem(notesKey) || ''; }
  catch { $('notes-status').textContent = 'Penyimpanan catatan tidak tersedia pada peramban ini.'; }
}
$('coach-notes').addEventListener('input', () => { notesDirty = true; $('notes-status').textContent = 'Belum disimpan.'; });
$('save-notes').addEventListener('click', () => {
  try {
    localStorage.setItem(notesKey, $('coach-notes').value);
    notesDirty = false; $('notes-status').textContent = 'Catatan tersimpan di peramban ini.';
  } catch { $('notes-status').textContent = 'Catatan belum tersimpan. Periksa penyimpanan peramban.'; }
});
window.addEventListener('storage', event => {
  if ((!event.key || event.key.startsWith(tacticPrefix)) && dialog.open) listSaved();
  if ((!event.key || event.key === notesKey) && !notesDirty) loadNotes();
});
window.addEventListener('beforeunload', event => {
  if (dirty || notesDirty) { event.preventDefault(); event.returnValue = true; }
});

function diagram() {
  const image = document.createElement('canvas');
  image.width = 2240; image.height = 1300;
  drawBoard(image, { ...boardView(), cursor: null }, 1000);
  return image;
}
$('export-png').addEventListener('click', () => {
  const name = $('board-title').textContent;
  diagram().toBlob(blob => {
    if (blob) { download(blob, name, 'png'); tell('Diagram lapangan siap diunduh.'); }
    else tell('Diagram belum dapat dibuat. Coba unduh kembali.');
  }, 'image/png');
});

function prepareCard() {
  const card = $('coaching-print'); card.replaceChildren();
  function add(tag, value) {
    const item = document.createElement(tag); item.textContent = value; card.append(item); return item;
  }
  add('h1', $('board-title').textContent);
  add('p', 'Garis Main · Kartu latihan · ' + $('play-status').textContent);
  const img = new Image(); img.alt = 'Diagram taktik pada momen yang dipilih'; img.src = diagram().toDataURL('image/png'); card.append(img);
  add('p', 'Biru menyerang ke kanan · Garis utuh: lari · Garis putus-putus: umpan atau tembakan.');
  if (mode === 'plan') {
    add('h2', 'Rangkaian permainan');
    add('p', 'Tim biru ' + shapeName(plan.formations.A) + ' · Tim merah ' + shapeName(plan.formations.B));
    const list = add('ol', '');
    plan.phases.forEach((action, i) => {
      const li = document.createElement('li');
      li.textContent = phaseActions(action, nominal.segments[i]).map(row => row.text).join(' · ') || 'Posisi awal';
      list.append(li);
    });
  } else if (mode === 'lesson') {
    add('h2', $('lesson-verdict').textContent); add('p', $('lesson-reason').textContent);
  } else {
    add('p', $('quiz-question').textContent);
    if (answer !== null) add('p', $('quiz-feedback').textContent);
  }
  if ($('coach-notes').value.trim()) { add('h2', 'Catatan pelatih'); add('p', $('coach-notes').value); }
}
window.addEventListener('beforeprint', () => { stop(); paint(); prepareCard(); });
$('print-card').addEventListener('click', () => window.print());

loadNotes(); rebuild();
new ResizeObserver(() => paint()).observe(canvas);
