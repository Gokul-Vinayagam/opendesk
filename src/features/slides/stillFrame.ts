import type { OcrLine } from '../ocr/types';
import type { pptxFrame } from './pptxFrame';
type Frame = ReturnType<typeof pptxFrame>;

// Map both the bitmap and the PDF search layer through the same slide transform.
export function framedText(lines: OcrLine[], { left, top, ratio, width, height }: Frame) {
  return lines
    .map((line) => {
      const b = line.box;
      const box = {
        x0: b.x0 * ratio + left,
        y0: b.y0 * ratio + top,
        x1: b.x1 * ratio + left,
        y1: b.y1 * ratio + top,
      };
      return { ...line, box };
    })
    .filter(
      ({ box: b }) =>
        b.x0 >= -0.02 && b.y0 >= -0.02 && b.x1 <= width * 96 + 0.02 && b.y1 <= height * 96 + 0.02,
    );
}
export function framedImage(
  source: HTMLCanvasElement,
  { left, top, ratio, width, height }: Frame,
  background: string,
) {
  const w = Math.round(width * 96),
    h = Math.round(height * 96);
  if (w === source.width && h === source.height && Math.abs(left) < 0.01 && Math.abs(top) < 0.01)
    return source;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Cannot create the requested image. Reduce the slide size.');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, left, top, 1280 * ratio, 720 * ratio);
  return canvas;
}
