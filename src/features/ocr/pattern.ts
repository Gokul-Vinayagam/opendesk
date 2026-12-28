import type { OcrProject, Box } from './types';
export function features(gray: number[], width: number) {
  const dark = Math.min(...gray),
    light = Math.max(...gray);
  if (light - dark < 35)
    throw Error('Select an area with clear dark writing on a light background.');
  const points = gray.flatMap((v, i) =>
    v < (dark + light) / 2 ? [{ x: i % width, y: Math.floor(i / width) }] : [],
  );
  if (points.length < 4) throw Error('Select a larger writing sample.');
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y);
  const left = Math.min(...xs),
    top = Math.min(...ys);
  const w = Math.max(...xs) - left + 1,
    h = Math.max(...ys) - top + 1;
  const size = Array<number>(24 * 12).fill(0);
  const scale = Math.min(23 / w, 11 / h);
  for (const p of points) {
    const x = (p.x - left + 0.5 - w / 2) * scale + 11.5,
      y = (p.y - top + 0.5 - h / 2) * scale + 5.5;
    for (const a of [Math.floor(x), Math.ceil(x)])
      for (const b of [Math.floor(y), Math.ceil(y)])
        size[b * 24 + a] += (1 - Math.abs(a - x)) * (1 - Math.abs(b - y));
  }
  const norm = Math.hypot(...size);
  return size.map((v) => Math.round((255 * v) / norm));
}
export function sample(image: ImageBitmap, box: Box) {
  const el = document.createElement('canvas');
  el.width = 96;
  el.height = 48;
  const ctx = el.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 96, 48);
  ctx.drawImage(image, box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0, 0, 0, 96, 48);
  const pixels = ctx.getImageData(0, 0, 96, 48).data;
  const gray = Array.from(
    { length: 96 * 48 },
    (_, i) => (pixels[i * 4] + pixels[i * 4 + 1] + pixels[i * 4 + 2]) / 3,
  );
  return features(gray, 96);
}
export function recognize(pixels: number[], samples: OcrProject['handwriting']) {
  const matches = new Map<string, number>();
  for (const item of samples ?? []) {
    const score =
      pixels.reduce((n, v, i) => n + v * item.pixels[i], 0) /
      (Math.hypot(...pixels) * Math.hypot(...item.pixels));
    if (score > 0.55 && score > (matches.get(item.label) ?? 0)) matches.set(item.label, score);
  }
  return [...matches].sort((a, b) => b[1] - a[1]).slice(0, 3);
}
