import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  blankPhase, compilePlay, formations, frameAt, lessons, lineup, offsideAtKick,
  newTactic, openingPlay, readTactic, repairActions, startingScene, teachingPlay,
} from '../frontend/src/studio-model.js';
import { copyPreset, tacticPresets } from '../frontend/src/studio-presets.js';

test('semua contoh dapat diedit, diekspor dan dimainkan sampai fase akhir', () => {
  for (const [group, presets] of Object.entries(tacticPresets)) {
    assert.equal(presets.length, 4);
    for (const [i, preset] of presets.entries()) {
      const plan = copyPreset(group, i);
      assert.deepEqual(readTactic(JSON.parse(JSON.stringify(plan))), preset.plan);
      const play = compilePlay(plan);
      assert.equal(play.segments.length, plan.phases.length, plan.name);
      assert.ok(play.segments.every(s => s.duration > 0));
      if (group === 'attack') assert.ok(plan.phases.at(-1).shot);
      else assert.ok(plan.phases.every(p => p.runs.some(r => r.player.startsWith('B'))));
      plan.players[0].x = 50;
      plan.phases[0].runs.length = 0;
      assert.notEqual(preset.plan.players[0].x, 50);
      assert.ok(preset.plan.phases[0].runs.length);
    }
  }
  for (const [name, defender] of [['Tekanan tinggi', 'B6'], ['Jebakan di sayap', 'B11']]) {
    const { plan } = tacticPresets.defence.find(preset => preset.plan.name === name);
    const [entry, trap] = compilePlay(plan).segments;
    assert.equal(entry.hit, null);
    assert.equal(trap.end.ball.owner, defender);
  }
  const custom = newTactic();
  assert.equal(custom.players.length, 22);
  assert.deepEqual(custom.phases, [blankPhase()]);
  assert.equal(compilePlay(readTactic(custom)).duration, 0);
});

test('enam formasi mempunyai sebelas nomor unik dan bisa dicerminkan', () => {
  assert.equal(Object.keys(formations).length, 6);
  for (const formation of Object.keys(formations)) {
    const blue = lineup('A', formation), red = lineup('B', formation);
    assert.equal(new Set(blue.map(p => p.id)).size, 11);
    assert.equal(blue[0].id, 'A1');
    assert.deepEqual(blue.slice(1).map(p => p.x).filter((x, i, a) => i === 0 || a[i-1] !== x).map(x => blue.filter(p => p.x === x).length),
      formation.split('-').map(Number));
    blue.forEach((p,i) => assert.ok(Math.abs(105 - p.x - red[i].x) < .01));
  }
});

test('umpan menuju tujuan lari dan penerima memulai fase berikutnya dengan bola', () => {
  const plan = openingPlay(), original = JSON.stringify(plan), play = compilePlay(plan);
  const [one, two, shot] = play.segments;
  assert.equal(one.start.ball.owner, 'A8');
  assert.deepEqual(one.end.ball, { x: 76, y: 10, owner: 'A11' });
  assert.deepEqual(two.start, one.end);
  assert.deepEqual(shot.start.ball, { x: 87, y: 33, owner: 'A9' });
  assert.equal(shot.end.ball.x, 105);
  const midway = frameAt(play, one.duration / 2);
  assert.equal(midway.scene.ball.x, (one.start.ball.x + one.end.ball.x) / 2);
  assert.equal(frameAt(play, play.duration).scene, shot.end);
  assert.equal(JSON.stringify(plan), original);
});

test('intersep menghentikan rangkaian pada lawan pertama yang menjangkau lintasan', () => {
  const plan = openingPlay();
  plan.players = [
    { id: 'A8', x: 10, y: 34 }, { id: 'A9', x: 70, y: 34 },
    { id: 'B4', x: 40, y: 34 }, { id: 'B2', x: 25, y: 37 },
  ];
  plan.phases = [{ ...blankPhase(), runs: [{ player: 'B2', x: 25, y: 25 }], passTo: 'A9' },
    { ...blankPhase(), shot: 'middle' }];
  const cut = compilePlay(plan, true), complete = compilePlay(plan, false);
  assert.equal(cut.segments.length, 1);
  assert.equal(cut.segments[0].hit.id, 'B2');
  assert.equal(cut.segments[0].end.ball.owner, 'B2');
  assert.ok(cut.duration < complete.segments[0].duration);
  assert.equal(complete.segments.length, 2);
  plan.players.filter(p => p.id[0] === 'B').forEach(p => { p.y = 5; });
  plan.phases[0].runs = [];
  assert.equal(compilePlay(plan, true).segments[0].hit, null);
});

test('penilaian memakai posisi saat umpan, lawan kedua terakhir dan keterlibatan', () => {
  assert.deepEqual(lessons.map((item,i) => offsideAtKick(startingScene(teachingPlay(i)), item.involved).offence),
    [true, false, false, false, false]);
  const plan = teachingPlay(1), play = compilePlay(plan);
  assert.equal(offsideAtKick(play.segments[0].start, true).offence, false);
  assert.ok(play.segments[0].end.ball.x > play.segments[0].start.ball.x);
  const own = teachingPlay(0);
  own.players.find(p => p.id === 'B1').x = 54;
  own.players.find(p => p.id === 'A9').x = 71;
  assert.equal(offsideAtKick(startingScene(own), true).offence, true);
  own.players.find(p => p.id === 'A9').x = 52.5;
  assert.equal(offsideAtKick(startingScene(own), true).offence, false);
});

test('JSON bisa dipulihkan dan referensi serta urutan fase yang rusak ditolak', () => {
  const plan = openingPlay();
  assert.deepEqual(readTactic(JSON.parse(JSON.stringify(plan))), plan);
  for (const corrupt of [
    p => { p.version = 2; }, p => { p.players[0].x = 106; }, p => { p.players[1].id = p.players[0].id; },
    p => { p.ball.owner = 'C7'; }, p => { p.phases[0].passTo = 'B2'; },
    p => { p.phases[0].runs[0].player = 'A99'; }, p => { p.phases[0].shot = 'middle'; },
    p => { p.phases[1].passTo = p.phases[0].passTo; }, p => { p.formations.B = '__proto__'; },
  ]) {
    const broken = structuredClone(plan); corrupt(broken); assert.throws(() => readTactic(broken));
  }
  plan.players = plan.players.filter(p => p.id !== 'A8' && p.id !== 'A11');
  repairActions(plan);
  assert.equal(plan.ball.owner, null);
  assert.deepEqual(readTactic(plan), plan);
  const empty = { ...plan, players: [], ball: null, phases: [blankPhase()] };
  assert.equal(compilePlay(readTactic(empty)).duration, 0);
});
