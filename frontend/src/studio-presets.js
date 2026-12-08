import { blankPhase, formations, newTactic, openingPlay } from './studio-model.js';

const run = (player, x, y) => ({ player, x, y });
const pass = (passTo, ...runs) => ({ ...blankPhase(), passTo, runs });
const shot = target => ({ ...blankPhase(), shot: target });

function example({ name, attack, defence, owner, block, positions, phases, interceptions = false }) {
  const plan = newTactic(attack, defence);
  const players = new Map(plan.players.map(p => [p.id, p]));
  if (block) {
    formations[defence].forEach((row, i) => {
      for (const number of row) {
        const defender = players.get('B' + number);
        defender.x = block.depths[i];
        defender.y = Math.round(34 + (defender.y - 34) * block.spread);
      }
    });
  }
  for (const [id, [x, y]] of Object.entries(positions)) Object.assign(players.get(id), { x, y });
  const holder = players.get(owner);
  return { ...plan, name, ball: { x: holder.x, y: holder.y, owner }, phases, interceptions };
}

export const tacticPresets = {
  attack: [
    {
      description: 'Biru 8 melepas umpan ke sayap kiri. Biru 11 menyusul bola lalu mengirimnya ke Biru 9 di depan gawang.',
      plan: openingPlay(),
    },
    {
      description: 'Biru 10 mengumpan ke kaki penyerang, melewati bek, lalu menerima umpan balik untuk menembak.',
      plan: example({
        name: 'Umpan satu-dua', attack: '4-2-3-1', defence: '4-4-2', owner: 'A10',
        positions: { A10: [60, 31], A9: [75, 32], B6: [65, 33], B9: [43, 22], B10: [43, 46] },
        phases: [pass('A9', run('A10', 72, 22)), pass('A10', run('A10', 86, 24)), shot('upper')],
      }),
    },
    {
      description: 'Saat merah menumpuk di satu sisi, Biru 8 memindahkan bola ke sayap jauh. Biru 11 mengirim umpan tarik ke tengah.',
      plan: example({
        name: 'Alih sisi serangan', attack: '3-4-3', defence: '4-4-2', owner: 'A7',
        positions: { A7: [64, 9], A8: [53, 25], A11: [68, 58], B3: [82, 45], B11: [64, 42], B8: [62, 33] },
        phases: [pass('A8', run('A2', 71, 7)), pass('A11', run('A11', 84, 58)),
          pass('A9', run('A9', 82, 38)), shot('middle')],
      }),
    },
    {
      description: 'Dari area sendiri, Biru 6 mencari Biru 10 di antara lini. Biru 9 berlari ke ruang di belakang bek terakhir.',
      plan: example({
        name: 'Serangan balik cepat', attack: '4-4-2', defence: '4-3-3', owner: 'A6',
        block: { depths: [68, 50, 24], spread: 1 },
        positions: { A6: [31, 37], A10: [48, 26], A9: [53, 45] },
        phases: [pass('A10', run('A10', 55, 25), run('A9', 63, 43)),
          pass('A9', run('A9', 84, 41)), shot('lower')],
      }),
    },
  ],
  defence: [
    {
      description: 'Lima bek merah menjaga kotak penalti. Bek sayap dan gelandang terdekat bergeser ke arah bola, lalu merapat saat bola kembali ke tengah.',
      plan: example({
        name: 'Blok rendah', attack: '4-3-3', defence: '5-3-2', owner: 'A8',
        block: { depths: [89, 78, 68], spread: .84 },
        positions: { A8: [63, 32], A11: [74, 11], A9: [84, 37] },
        phases: [pass('A11', run('B2', 81, 13), run('B6', 75, 18), run('B4', 87, 24), run('B8', 79, 28)),
          pass('A8', run('B2', 89, 15), run('B6', 78, 22), run('B4', 89, 25), run('B8', 78, 34))],
      }),
    },
    {
      description: 'Dua penyerang merah menutup jalur tengah. Begitu bola pindah ke kanan, kedua lini berisi empat pemain ikut bergeser.',
      plan: example({
        name: 'Blok menengah', attack: '4-2-3-1', defence: '4-4-2', owner: 'A4',
        block: { depths: [75, 61, 48], spread: .92 },
        positions: { A4: [30, 24], A8: [45, 40], A11: [57, 57] },
        phases: [pass('A8', run('B9', 47, 33), run('B10', 49, 43), run('B6', 60, 30), run('B8', 58, 40)),
          pass('A11', run('B7', 62, 24), run('B6', 62, 36), run('B8', 60, 47), run('B11', 59, 55),
            run('B2', 76, 23), run('B4', 76, 36), run('B5', 75, 45), run('B3', 72, 55))],
      }),
    },
    {
      description: 'Merah 11 menekan bek yang menerima bola dari kiper. Merah 6 membaca umpan berikutnya dan memotong jalur ke tengah.',
      plan: example({
        name: 'Tekanan tinggi', attack: '4-3-3', defence: '4-3-3', owner: 'A1', interceptions: true,
        block: { depths: [62, 46, 26], spread: .95 },
        positions: { A4: [17, 22], A6: [32, 34], A8: [38, 39], A10: [41, 57], B6: [39, 28] },
        phases: [pass('A4', run('B11', 21, 18), run('B9', 21, 34), run('B6', 26, 29)),
          pass('A6', run('B6', 24, 28), run('B11', 18, 20))],
      }),
    },
    {
      description: 'Bek merah menutup ruang di sepanjang garis samping. Gelandang sayap datang dari dalam untuk memotong umpan keluar.',
      plan: example({
        name: 'Jebakan di sayap', attack: '4-3-3', defence: '4-4-2', owner: 'A8', interceptions: true,
        block: { depths: [80, 68, 52], spread: 1 },
        positions: { A8: [50, 42], A7: [68, 61], A10: [56, 45], A11: [60, 12], B10: [47, 34] },
        phases: [pass('A7', run('B3', 74, 61), run('B11', 65, 51), run('B8', 64, 42)),
          pass('A10', run('B11', 60, 55), run('B3', 70, 62))],
      }),
    },
  ],
};

export function copyPreset(group, index) {
  return structuredClone(tacticPresets[group][index].plan);
}
