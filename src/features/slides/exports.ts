import { pptxFrame } from './pptxFrame';
import { framedImage, framedText } from './stillFrame';
import html2canvas from 'html2canvas';
import { positionedText } from '../writer/pagination';
import { addInvisibleText } from '../ocr/invisibleText';
import { PDFDocument } from 'pdf-lib';
import { workerRequest } from '../converter/worker';
import { createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import Stage from './Stage';
import { visibleSlide } from './master';
import type { Deck, Slide } from './model';
export function exportPresentation(d: Deck, signal: AbortSignal, format: 'odp' | 'pptx' = 'pptx') {
  return workerRequest<ArrayBuffer>(
    () => new Worker(new URL('./slides.worker.ts', import.meta.url), { type: 'module' }),
    { deck: d, format },
    signal,
    () => {},
  );
}
async function pageCanvas(element: HTMLElement, signal: AbortSignal, width = 1280) {
  signal.throwIfAborted();
  if (element.querySelector('[role="alert"]'))
    throw new Error('Fix invalid chart data before exporting.');
  await document.fonts.ready;
  for (const table of element.querySelectorAll<HTMLElement>('.slide-data-table')) {
    const frame = table.closest<HTMLElement>('.slide-object');
    if (
      frame &&
      (table.scrollHeight > frame.clientHeight + 2 || table.scrollWidth > frame.clientWidth + 2)
    )
      throw new Error(
        'Table text does not fit. Enlarge the table, reduce its font size or split it across slides.',
      );
  }
  await Promise.all(Array.from(element.querySelectorAll('img')).map((img) => img.decode()));
  signal.throwIfAborted();
  // The capture iframe can lack a service worker. Reuse the CSS already loaded in the editor.
  const styles = Array.from(document.styleSheets)
    .flatMap((sheet) => {
      if (!sheet.href || new URL(sheet.href).origin !== location.origin) return [];
      return Array.from(sheet.cssRules, (rule) => rule.cssText);
    })
    .join('\n');
  return html2canvas(element, {
    ignoreElements: (node) =>
      node.tagName === 'LINK' &&
      (node.getAttribute('rel') === 'modulepreload' ||
        (!!styles && node.getAttribute('rel') === 'stylesheet')),
    onclone: async (doc) => {
      const style = doc.createElement('style');
      style.textContent = styles;
      doc.head.append(style);
      // Force layout before waiting for fonts in the cloned page.
      doc.body.getBoundingClientRect();
      await doc.fonts.ready;
    },
    scale: width / element.clientWidth,
    backgroundColor: null,
    logging: false,
  });
}
async function pageImage(
  element: HTMLElement,
  signal: AbortSignal,
  frame: ReturnType<typeof pptxFrame>,
  background: string,
) {
  const source = await pageCanvas(element, signal);
  let c = source;
  try {
    signal.throwIfAborted();
    c = framedImage(source, frame, background);
    return await new Promise<Blob>((resolve, reject) =>
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('Image export failed.'))), 'image/png'),
    );
  } finally {
    source.width = source.height = 0;
    c.width = 0;
    c.height = 0;
  }
}
export async function scenePixels(
  host: HTMLElement,
  slide: Slide,
  signal: AbortSignal,
  deck: Deck,
  size: { width: number; height: number },
) {
  const frame = pptxFrame(deck);
  const scale = Math.min(size.width / (frame.width * 96), size.height / (frame.height * 96));
  const width = scale * frame.ratio > 0.5 ? 1280 : 640;
  signal.throwIfAborted();
  const root = createRoot(host);
  try {
    flushSync(() => root.render(createElement(Stage, { slide, readonly: true })));
    const canvas = await pageCanvas(
      host.querySelector<HTMLElement>('.slide-stage')!,
      signal,
      width,
    );
    try {
      signal.throwIfAborted();
      const context = canvas.getContext('2d');
      if (!context || canvas.width !== width || canvas.height !== (width * 9) / 16)
        throw new Error('The slide could not be captured at the requested size.');
      if (
        size.width === width &&
        size.height === canvas.height &&
        Math.abs(frame.left) + Math.abs(frame.top) < 0.001
      )
        return context.getImageData(0, 0, canvas.width, canvas.height).data;
      const output = document.createElement('canvas');
      output.width = size.width;
      output.height = size.height;
      try {
        const ctx = output.getContext('2d');
        if (!ctx) throw Error('Cannot create the movie frame.');
        ctx.fillStyle = slide.background;
        ctx.fillRect(0, 0, size.width, size.height);
        ctx.imageSmoothingQuality = 'high';
        const w = 1280 * scale * frame.ratio,
          h = 720 * scale * frame.ratio;
        ctx.drawImage(canvas, (size.width - w) / 2, (size.height - h) / 2, w, h);
        return ctx.getImageData(0, 0, size.width, size.height).data;
      } finally {
        output.width = output.height = 0;
      }
    } finally {
      canvas.width = canvas.height = 0;
    }
  } finally {
    root.unmount();
  }
}
// Mount only the page being captured. The live editor and its selection stay untouched.
export async function exportImage(
  host: HTMLElement,
  d: Deck,
  s: Slide,
  signal: AbortSignal,
  pdf?: PDFDocument,
) {
  signal.throwIfAborted();
  const root = createRoot(host);
  try {
    const slide = visibleSlide(d, s),
      frame = pptxFrame(d);
    if (d.restoreFrame) slide.items.forEach(frame.position);
    flushSync(() => root.render(createElement(Stage, { slide, readonly: true })));
    const element = host.querySelector<HTMLElement>('.slide-stage')!;
    const b = await pageImage(element, signal, frame, slide.background);
    signal.throwIfAborted();
    if (pdf) {
      const image = await pdf.embedPng(await b.arrayBuffer());
      const width = frame.width * 72,
        height = frame.height * 72;
      const page = pdf.addPage([width, height]);
      page.drawImage(image, { x: 0, y: 0, width, height });
      addInvisibleText(pdf, page, framedText(positionedText(element), frame), 0.75);
    }
    return b;
  } finally {
    root.unmount();
  }
}
export async function exportPdf(
  host: HTMLElement,
  d: Deck,
  signal: AbortSignal,
  progress: (s: string) => void,
) {
  const pdf = await PDFDocument.create();
  for (const [index, slide] of d.slides.entries()) {
    progress(`Rendering slide ${index + 1} of ${d.slides.length}`);
    await exportImage(host, d, slide, signal, pdf);
  }
  signal.throwIfAborted();
  const data = await pdf.save();
  signal.throwIfAborted();
  return new Blob([data as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
}
