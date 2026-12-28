import type { PDFDocumentProxy } from 'pdfjs-dist';
import { studioBytes } from './studioClient';
import type { Mark, RasterPage } from './studioTypes';

export type Quality = 'balanced' | 'small' | 'sanitize' | 'clean' | 'enhance' | 'straighten';
export function bounds(mark: Mark, w: number, h: number) {
  const { x, y, width, height } = mark;
  if (
    ![x, y, width, height].every(Number.isFinite) ||
    x < 0 ||
    y < 0 ||
    width <= 0 ||
    height <= 0 ||
    x + width > 1.000001 ||
    y + height > 1.000001
  )
    throw Error('Invalid redaction area. Reposition it before exporting.');
  const left = Math.floor(x * w),
    top = Math.floor(y * h);
  return {
    left,
    top,
    width: Math.ceil((x + width) * w) - left,
    height: Math.ceil((y + height) * h) - top,
  };
}
async function erase(ctx: CanvasRenderingContext2D, mark: Mark, scale: number) {
  const { canvas } = ctx;
  const box = bounds(mark, canvas.width, canvas.height);
  const { left, top, width, height } = box;
  ctx.fillStyle = mark.image || mark.text ? 'white' : 'black';
  ctx.fillRect(left, top, width, height);
  // Check the actual opaque pixels before encoding. Never copy source streams.
  const rgba = ctx.getImageData(left, top, width, height).data;
  const channel = mark.image || mark.text ? 255 : 0;
  for (let i = 0; i < rgba.length; i += 4)
    if (
      rgba[i] !== channel ||
      rgba[i + 1] !== channel ||
      rgba[i + 2] !== channel ||
      rgba[i + 3] !== 255
    )
      throw Error('Could not verify the erased area.');
  if (mark.image) {
    const img = new Image();
    img.src = mark.image;
    await img.decode();
    ctx.drawImage(img, left, top, width, height);
  } else if (mark.text) {
    ctx.fillStyle = mark.color;
    ctx.font = mark.fontSize * scale + 'px sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText(mark.text, left, top, width);
  }
}
export async function rebuild(
  pdf: PDFDocumentProxy,
  quality: Quality,
  marks: Mark[],
  signal: AbortSignal,
  progress: (value: string) => void,
  angle = 0,
) {
  if (pdf.isPureXfa)
    throw Error('Could not render dynamic XFA forms reliably. No copy was created.');
  const sanitize = quality === 'sanitize';
  if (
    sanitize &&
    (!marks.length ||
      marks.some(
        (m) =>
          m.kind !== 'redact' || !Number.isInteger(m.page) || m.page < 0 || m.page >= pdf.numPages,
      ))
  )
    throw Error('Choose valid redaction areas.');
  const pages: RasterPage[] = [];
  let total = 0;
  for (let i = 0; i < pdf.numPages; i++) {
    signal.throwIfAborted();
    progress('Rendering page ' + (i + 1) + ' of ' + pdf.numPages);
    const page = await pdf.getPage(i + 1);
    const base = page.getViewport({ scale: 1 });
    const view = page.getViewport({ scale: quality === 'small' ? 1.25 : 2 });
    const canvas = document.createElement('canvas');
    const w = Math.ceil(view.width),
      h = Math.ceil(view.height);
    if (
      !Number.isSafeInteger(w * h) ||
      w * h > 12000000 ||
      Math.max(w, h) > 8192 ||
      Math.min(w, h) < 1
    )
      throw Error('Page exceeds safe image limits. No copy created.');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: sanitize });
    if (!ctx) throw Error('Could not allocate a page image.');
    const task = page.render({
      canvas,
      canvasContext: ctx,
      viewport: view,
      background: 'white',
      transform: [w / view.width, 0, 0, h / view.height, 0, 0],
    });
    const cancel = () => task.cancel();
    signal.addEventListener('abort', cancel, { once: true });
    try {
      await task.promise;
    } finally {
      signal.removeEventListener('abort', cancel);
    }
    if (sanitize) for (const mark of marks.filter((m) => m.page === i)) await erase(ctx, mark, w);
    if (quality === 'enhance' || quality === 'straighten') {
      const copy = document.createElement('canvas');
      copy.width = w;
      copy.height = h;
      copy.getContext('2d')!.drawImage(canvas, 0, 0);
      ctx.save();
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, w, h);
      if (quality === 'enhance') {
        const pixels = ctx.createImageData(w, h);
        const data = copy.getContext('2d')!.getImageData(0, 0, w, h).data;
        for (let j = 0; j < data.length; j++)
          pixels.data[j] = j % 4 === 3 ? 255 : (data[j] - 128) * 1.35 + 139;
        ctx.putImageData(pixels, 0, 0);
      } else {
        const a = (angle * Math.PI) / 180,
          k = 1 / (Math.abs(Math.cos(a)) + Math.max(w / h, h / w) * Math.abs(Math.sin(a)));
        ctx.translate(w / 2, h / 2);
        ctx.rotate(a);
        ctx.scale(k, k);
        ctx.drawImage(copy, -w / 2, -h / 2);
      }
      copy.width = 0;
      ctx.restore();
    }
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(
        resolve,
        sanitize ? 'image/png' : 'image/jpeg',
        quality === 'small' ? 0.65 : 0.87,
      ),
    );
    canvas.width = canvas.height = 0;
    if (!blob || blob.type !== (sanitize ? 'image/png' : 'image/jpeg'))
      throw Error('Could not encode this page safely.');
    total += blob.size;
    if (total > 96 * 1024 * 1024)
      throw Error('The image copy exceeds the memory limit. Split the PDF first.');
    pages.push({
      width: base.width,
      height: base.height,
      image: await blob.arrayBuffer(),
      png: sanitize,
    });
  }
  signal.throwIfAborted();
  progress('Building a new image-only PDF…');
  return studioBytes({ kind: 'raster', pages }, signal);
}
