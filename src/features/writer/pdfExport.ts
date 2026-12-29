import { workerRequest } from '../converter/worker';
import { runningFooter } from './pageNumber';
import html2canvas from 'html2canvas';
import { dimensions, type WriterDocument } from './model';
import { paperDesign, surface } from './desk/layout';
import { pageSlices, positionedText, printGroups } from './pagination';
import type { OcrLine } from '../ocr/types';
import { abortable } from '../ocr/cancel';
export interface PrintPages {
  spread?: boolean;
  title: string;
  lines: OcrLine[][];
  pages: Blob[];
  width: number;
  height: number;
}
const png = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not render the page.'))),
      'image/png',
    ),
  );
async function layoutDocument(
  doc: WriterDocument,
  html: string,
  signal: AbortSignal,
  progress: (text: string) => void,
): Promise<PrintPages> {
  const [mmW, mmH] = dimensions(doc.setup);
  const d = paperDesign(doc.setup),
    mm = 96 / 25.4,
    top = d.top * mm,
    bottom = d.bottom * mm,
    right = d.right * mm;
  const width = (mmW * 96) / 25.4,
    height = (mmH * 96) / 25.4,
    margin = d.left * mm;
  const host = document.createElement('div');
  host.className = 'writer-prose writer-export-host';
  host.style.cssText = `position:absolute;left:-10000px;top:0;width:${width - margin - right}px;background:white;color:#202824;`;
  Object.assign(host.style, surface(doc.setup), {
    columnCount: String(d.columns),
    columnGap: '8mm',
  });
  if (d.lines) host.classList.add('wd-lines');
  if (d.grid) host.classList.add('wd-genko');
  host.innerHTML = html;
  document.body.append(host);
  const pages: Blob[] = [];
  const perPage: OcrLine[][] = [];
  try {
    await document.fonts.ready;
    await Promise.all(Array.from(host.querySelectorAll('img')).map((img) => img.decode()));
    signal.throwIfAborted();
    for (const img of host.querySelectorAll('img')) {
      img.style.maxHeight = `${height - top - bottom - 4}px`;
      img.style.objectFit = 'contain';
    }
    const rect = host.getBoundingClientRect();
    const lines = positionedText(host);
    const ends = Array.from(
      host.querySelectorAll('p,h1,h2,h3,h4,h5,h6,tr,img,aside,[data-shape]'),
    ).map((el) => el.getBoundingClientRect().bottom - rect.top);
    const forced = Array.from(host.querySelectorAll('[data-page-break],[data-section-break]')).map(
      (el) => el.getBoundingClientRect().top - rect.top,
    );
    const slices = pageSlices(
      host.scrollHeight,
      height - top - bottom,
      [...ends, ...lines.map((l) => l.box.y1)],
      forced,
      printGroups(host, lines),
    );
    let bytes = 0;
    for (const [index, slice] of slices.entries()) {
      signal.throwIfAborted();
      progress(`Rendering page ${index + 1} of ${slices.length}`);
      const image = await html2canvas(host, {
        backgroundColor: d.background,
        scale: 1.5,
        width: width - margin - right,
        height: slice.end - slice.start,
        x: 0,
        y: slice.start,
        logging: false,
        useCORS: false,
      });
      signal.throwIfAborted();
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(width * 1.5);
      canvas.height = Math.ceil(height * 1.5);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas export is unavailable.');
      ctx.scale(1.5, 1.5);
      ctx.fillStyle = d.background;
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(image, margin, top, image.width / 1.5, image.height / 1.5);
      if (d.border) {
        ctx.strokeStyle = d.accent;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(20, 20, width - 40, height - 40);
      }
      if (d.watermark) {
        ctx.save();
        ctx.translate(width / 2, height / 2);
        ctx.rotate(-Math.PI / 5);
        ctx.fillStyle = d.accent;
        ctx.globalAlpha = 0.18;
        ctx.font = 'bold 64px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(d.watermark, 0, 0, width * 0.85);
        ctx.restore();
      }
      image.width = 0;
      image.height = 0;
      const textLines = lines
        .filter((l) => l.box.y0 >= slice.start - 0.5 && l.box.y0 < slice.end)
        .map((l) => ({
          ...l,
          box: {
            x0: l.box.x0 + margin,
            x1: l.box.x1 + margin,
            y0: l.box.y0 - slice.start + top,
            y1: l.box.y1 - slice.start + top,
          },
        }));
      const extra = (text: string, y: number) => {
        if (!text) return;
        ctx.fillStyle = '#34433d';
        ctx.font = '12px "DM Sans", sans-serif';
        ctx.fillText(text, margin, y, width - margin - right);
        textLines.push({
          text,
          original: text,
          confidence: 100,
          words: [],
          block: 0,
          paragraph: 0,
          box: {
            x0: margin,
            x1: Math.min(width - margin, margin + ctx.measureText(text).width),
            y0: y - 12,
            y1: y + 2,
          },
        });
      };
      const current =
        index === 0 && doc.setup.first
          ? doc.setup.first
          : index % 2 && doc.setup.even
            ? doc.setup.even
            : doc.setup;
      extra(current.header, Math.max(14, top / 2));
      extra(
        runningFooter(
          current.footer,
          current.numbers,
          index,
          d.start,
          slices.length,
          !!doc.setup.totalPages,
          d.numbering,
        ),
        height - Math.max(10, bottom / 2),
      );
      const blob = await png(canvas);
      canvas.width = 0;
      canvas.height = 0;
      bytes += blob.size;
      if (bytes > 96 * 1024 * 1024)
        throw new Error('Rendered pages exceed the 96 MB export limit. Use a smaller document.');
      pages.push(blob);
      perPage.push(textLines);
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
    signal.throwIfAborted();
    return { title: doc.name, pages, width, height, lines: perPage };
  } finally {
    host.remove();
  }
}
export const renderPreview = (
  doc: WriterDocument,
  html: string,
  signal: AbortSignal,
  progress: (s: string) => void,
) => abortable(layoutDocument(doc, html, signal, progress), signal);
export function selectedPdf(
  preview: PrintPages,
  selected: number[],
  perSheet: number,
  signal: AbortSignal,
  progress: (s: string) => void,
) {
  const { width, height, title } = preview;
  const pages = selected.map((n) => ({ image: preview.pages[n - 1], lines: preview.lines[n - 1] }));
  return workerRequest<Blob>(
    () => new Worker(new URL('./pdf.worker.ts', import.meta.url), { type: 'module' }),
    { width, height, title, pages, perSheet },
    signal,
    progress,
  );
}
export async function renderDocument(
  doc: WriterDocument,
  html: string,
  signal: AbortSignal,
  progress: (s: string) => void,
) {
  const preview = await renderPreview(doc, html, signal, progress);
  const blob = await selectedPdf(
    preview,
    preview.pages.map((_, i) => i + 1),
    1,
    signal,
    progress,
  );
  return { preview, blob };
}
export const renderCancelable = renderDocument;
