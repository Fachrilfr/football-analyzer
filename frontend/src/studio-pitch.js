import { drawMarkings } from './pitch-markings.js';
import { length, width, pitchPoint, secondLast } from './studio-model.js';

const field = { left: 35, top: 34, width: 1050, height: 582 };
const ink = '#08263a', chalk = '#f6f7ed', lime = '#dbe64c';
const kit = { A: '#80cbff', B: '#ff9784' };
const px = p => ({ x: field.left + p.x / length * field.width, y: field.top + p.y / width * field.height });
const markerScale = displayWidth => Math.max(1, Math.min(2.2, 690 / displayWidth));

export function drawFormation(canvas, team, players) {
  const ctx = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
  const inset = 9, innerW = w - 2 * inset, innerH = h - 2 * inset;
  ctx.fillStyle = '#113944'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#44636a'; ctx.lineWidth = 1.7;
  ctx.strokeRect(inset, inset, innerW, innerH);
  ctx.beginPath(); ctx.moveTo(w / 2, inset); ctx.lineTo(w / 2, h - inset); ctx.stroke();
  circle(ctx, w / 2, h / 2, 12); ctx.stroke();
  for (const p of players) {
    if (p.id[0] !== team) continue;
    circle(ctx, inset + p.x / length * innerW, inset + p.y / width * innerH, 4.8);
    ctx.fillStyle = p.id.slice(1) === '1' ? '#ffe09a' : kit[team]; ctx.fill();
  }
}

export function pointerPoint(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return pitchPoint(((event.clientX - rect.left) / rect.width * 1120 - field.left) / field.width * length,
    ((event.clientY - rect.top) / rect.height * 650 - field.top) / field.height * width);
}

export function playerAt(players, target, displayWidth) {
  const cursor = px(target);
  let nearest = null, radius = Math.max(22, 12 * 1120 / displayWidth);
  for (const p of players) {
    const at = px(p), d = Math.hypot(at.x - cursor.x, at.y - cursor.y);
    if (d <= radius) { nearest = p; radius = d; }
  }
  return nearest;
}

function circle(ctx, x, y, r) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI);
}

function grass(ctx) {
  ctx.fillStyle = '#146746'; ctx.fillRect(0, 0, 1120, 650);
  ctx.fillStyle = '#18734e';
  for (let i = 0; i < 12; i += 2) ctx.fillRect(field.left + i * field.width / 12, 0, field.width / 12, 650);
  ctx.save(); ctx.translate(field.left, field.top);
  drawMarkings(ctx, field, 'rgba(246,247,237,.85)');
  const goalWidth = field.height * 7.32 / width;
  ctx.lineWidth = 3;
  for (const x of [-15, field.width]) {
    ctx.strokeRect(x, (field.height - goalWidth) / 2, 15, goalWidth);
  }
  ctx.restore();
}

function guide(ctx, x, title, color, dashed, tagY, scale) {
  if (!Number.isFinite(x)) return;
  x = px({ x, y: 0 }).x;
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 2.5;
  ctx.setLineDash(dashed); ctx.beginPath(); ctx.moveTo(x, field.top); ctx.lineTo(x, field.top + field.height); ctx.stroke();
  ctx.font = 'bold ' + 14 * scale + 'px "Segoe UI", sans-serif';
  const w = ctx.measureText(title).width + 16;
  const left = Math.max(2, Math.min(1118 - w, x - w / 2));
  ctx.fillStyle = ink; ctx.fillRect(left, tagY, w, 23 * scale);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = color;
  ctx.fillText(title, left + w / 2, tagY + 11.5 * scale); ctx.restore();
}

function arrow(ctx, origin, dest, color, dashed, gap = 0) {
  const a = px(origin), b = px(dest);
  const angle = Math.atan2(b.y - a.y, b.x - a.x), d = Math.hypot(b.y - a.y, b.x - a.x);
  if (d < 9) return;
  ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(angle);
  const tip = Math.max(8, d - gap);
  ctx.strokeStyle = ctx.fillStyle = color; ctx.lineWidth = 4; ctx.lineCap = 'round';
  if (dashed) ctx.setLineDash([10, 9]);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(tip - 4, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(tip, 0); ctx.lineTo(tip - 14, -7); ctx.lineTo(tip - 14, 7); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function player(ctx, p, selected, scale) {
  const { x, y } = px(p), r = 17 * scale, team = kit[p.id[0]], keeper = p.id.slice(1) === '1';
  if (p.id === selected) {
    circle(ctx, x, y, r + 5 * scale); ctx.lineWidth = 3.5 * scale; ctx.strokeStyle = lime; ctx.stroke();
  }
  circle(ctx, x, y + 2.5 * scale, r + 1); ctx.fillStyle = 'rgba(0,20,30,.42)'; ctx.fill();
  circle(ctx, x, y, r); ctx.fillStyle = keeper ? '#ffe09a' : team; ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 3 * scale; ctx.stroke();
  if (keeper) { circle(ctx, x, y, r - 3 * scale); ctx.strokeStyle = team; ctx.lineWidth = 3 * scale; ctx.stroke(); }
  ctx.fillStyle = ink; ctx.font = 'bold ' + 17 * scale + 'px "Segoe UI", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(p.id.slice(1), x, y);
}

function football(ctx, ball, scale) {
  const r = 10 * scale, at = px(ball);
  if (ball.owner) { at.x += 14 * scale; at.y += 12 * scale; }
  circle(ctx, at.x, at.y, r); ctx.fillStyle = chalk; ctx.fill();
  ctx.lineWidth = 2.2 * scale; ctx.strokeStyle = ink; ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const angle = i * 2 * Math.PI / 5 - Math.PI / 2;
    const x = at.x + Math.cos(angle) * r * .53, y = at.y + Math.sin(angle) * r * .53;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath(); ctx.fillStyle = ink; ctx.fill();
}

export function drawBoard(canvas, { scene, guideScene, guides, phase, segment, selected, cursor }, displayWidth = canvas.clientWidth) {
  const ctx = canvas.getContext('2d'), scale = markerScale(displayWidth || 900);
  ctx.save();
  ctx.scale(canvas.width / 1120, canvas.height / 650);
  grass(ctx);
  if (guides) {
    guide(ctx, guideScene.ball?.x, 'Bola', chalk, [3, 7], 3, scale);
    guide(ctx, secondLast(guideScene.players), 'Lawan ke-2', '#ffe09a', [13, 7], 623 - (scale - 1) * 20, scale);
  }
  if (phase && segment) {
    const { start, end } = segment;
    for (const run of phase.runs) {
      const from = start.players.find(p => p.id === run.player);
      arrow(ctx, from, run, lime, false);
    }
    if (phase.passTo || phase.shot) {
      const receivingRun = phase.runs.some(run => run.player === phase.passTo);
      const gap = phase.passTo && !receivingRun ? 20 * scale : 0;
      arrow(ctx, start.ball, end.ball, phase.shot ? '#ffe09a' : chalk, true, gap);
    }
  }
  for (const p of scene.players) player(ctx, p, selected, scale);
  if (scene.ball) football(ctx, scene.ball, scale);
  if (cursor) {
    const at = px(cursor);
    circle(ctx, at.x, at.y, 12 * scale); ctx.strokeStyle = chalk; ctx.lineWidth = 3;
    ctx.setLineDash([4, 3]); ctx.stroke();
  }
  ctx.restore();
}
