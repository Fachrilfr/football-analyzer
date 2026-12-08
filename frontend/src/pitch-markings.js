export function drawMarkings(ctx, { width, height }, chalk) {
  ctx.strokeStyle = chalk;
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, width, height);
  ctx.beginPath(); ctx.moveTo(width / 2, 0); ctx.lineTo(width / 2, height); ctx.stroke();
  const rx = width * 9.15 / 105, ry = height * 9.15 / 68;
  ctx.beginPath(); ctx.ellipse(width / 2, height / 2, rx, ry, 0, 0, 2 * Math.PI); ctx.stroke();
  for (const [depth, span] of [[16.5, 40.32], [5.5, 18.32]]) {
    const boxWidth = depth / 105 * width, boxHeight = span / 68 * height;
    for (const x of [0, width - boxWidth]) ctx.strokeRect(x, (height - boxHeight) / 2, boxWidth, boxHeight);
  }
  ctx.fillStyle = ctx.strokeStyle;
  for (const x of [11 / 105, .5, 1 - 11 / 105]) {
    ctx.beginPath(); ctx.arc(x * width, height / 2, 4, 0, 2 * Math.PI); ctx.fill();
  }
  const arc = Math.acos(5.5 / 9.15);
  for (const [x, direction] of [[11 / 105, 0], [1 - 11 / 105, Math.PI]]) {
    ctx.beginPath(); ctx.ellipse(x * width, height / 2, rx, ry, 0, direction - arc, direction + arc); ctx.stroke();
  }
}
