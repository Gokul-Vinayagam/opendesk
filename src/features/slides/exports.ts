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
export async function pageImage(element: HTMLElement, signal: AbortSignal) {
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
  const c = await html2canvas(element, {
    scale: 1280 / element.clientWidth,
    backgroundColor: null,
    logging: false,
  });
  try {
    signal.throwIfAborted();
    return await new Promise<Blob>((resolve, reject) =>
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('Image export failed.'))), 'image/png'),
    );
  } finally {
    c.width = 0;
    c.height = 0;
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
    flushSync(() =>
      root.render(createElement(Stage, { slide: visibleSlide(d, s), readonly: true })),
    );
    const element = host.querySelector<HTMLElement>('.slide-stage')!;
    const b = await pageImage(element, signal);
    signal.throwIfAborted();
    if (pdf) {
      const image = await pdf.embedPng(await b.arrayBuffer());
      const page = pdf.addPage([960, 540]);
      page.drawImage(image, { x: 0, y: 0, width: 960, height: 540 });
      addInvisibleText(pdf, page, positionedText(element), 960 / element.clientWidth);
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
