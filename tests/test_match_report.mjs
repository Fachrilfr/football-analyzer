import assert from 'node:assert/strict';
import { test } from 'node:test';
import { respond } from '../frontend/src/match-report.js';

test('Waktu replay mengikuti tim dan umpan yang ditanyakan', () => {
  const one = { key: 'A', name: 'Tim 1', events: [] };
  const two = { key: 'B', name: 'Tim 2', events: [{video_t: 8}, {video_t: 194}] };
  const report = { teams: [one, two] };
  const last = respond('Kapan umpan terakhir tim biru?', report);
  assert.match(last.text, /3:14/);
  assert.deepEqual(last.clips.map(clip => clip.pass), two.events.slice(-1));
  assert.deepEqual(respond('Kapan umpan Tim 2?', report).clips.map(clip => clip.pass), two.events);
  const followup = respond('Kalau Tim 1?', report, last.topics);
  assert.match(followup.text, /Belum ada waktu umpan/);
  assert.deepEqual(followup.clips, []);
  assert.match(respond('Berapa gol dari umpan terakhir?', report).text, /belum diukur/);
});
