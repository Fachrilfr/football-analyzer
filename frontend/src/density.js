// Spread each tracking bin around its centre, preserving the relative number of observations.
const step = 10;
const deviation = step * .55;
const radius = Math.ceil(3.5 * deviation);
const kernel = Array.from({ length: 2 * radius + 1 }, (_, i) =>
  Math.exp(-0.5 * ((i - radius) / deviation) ** 2));

export function densitySurface(grid) {
  const width = grid[0].length * step, height = grid.length * step;
  const values = new Float32Array(width * height);
  let total = 0;
  grid.forEach((row, rowIndex) => row.forEach((count, columnIndex) => {
    if (!count) return;
    total += count;
    const cx = columnIndex * step + step / 2, cy = rowIndex * step + step / 2;
    for (let y = Math.max(0, cy - radius); y <= Math.min(height - 1, cy + radius); y++) {
      const weight = count * kernel[y - cy + radius];
      for (let x = Math.max(0, cx - radius); x <= Math.min(width - 1, cx + radius); x++) {
        values[y * width + x] += weight * kernel[x - cx + radius];
      }
    }
  }));
  return { width, height, values, total, peak: values.reduce((max, value) => Math.max(max, value), 0) };
}

export function densityImage(surface, max, palette) {
  if (!surface.total || !max) return null;
  const canvas = document.createElement("canvas");
  canvas.width = surface.width;
  canvas.height = surface.height;
  const ctx = canvas.getContext("2d");
  const swatch = document.createElement("canvas");
  swatch.width = 256;
  swatch.height = 1;
  const swatchCtx = swatch.getContext("2d");
  const ramp = swatchCtx.createLinearGradient(0, 0, 256, 0);
  palette.forEach((color, i) => ramp.addColorStop(i / (palette.length - 1), color));
  swatchCtx.fillStyle = ramp;
  swatchCtx.fillRect(0, 0, 256, 1);
  const colors = swatchCtx.getImageData(0, 0, 256, 1).data;
  const pixels = ctx.createImageData(surface.width, surface.height);
  surface.values.forEach((value, i) => {
    const intensity = Math.min(1, value / max);
    const color = 4 * Math.round(255 * intensity);
    pixels.data[i * 4] = colors[color];
    pixels.data[i * 4 + 1] = colors[color + 1];
    pixels.data[i * 4 + 2] = colors[color + 2];
    // Leave the turf visible at the low end of the density scale.
    pixels.data[i * 4 + 3] = 255 * Math.min(1, intensity * (palette.length - 1));
  });
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}
