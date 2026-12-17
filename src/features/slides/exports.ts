import html2canvas from 'html2canvas';
import { positionedText } from '../writer/pagination';
import { addInvisibleText } from '../ocr/invisibleText';
import { PDFDocument } from 'pdf-lib';
import { workerRequest } from '../converter/worker';
import type { Deck } from './model';
export function exportPptx(d: Deck, signal: AbortSignal) {
  return workerRequest<ArrayBuffer>(
    () => new Worker(new URL('./slides.worker.ts', import.meta.url), { type: 'module' }),
    d,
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
export async function exportPdf(
  elements: HTMLElement[],
  signal: AbortSignal,
  progress: (s: string) => void,
) {
  const pdf = await PDFDocument.create();
  for (let i = 0; i < elements.length; i++) {
    progress(`Rendering slide ${i + 1} of ${elements.length}`);
    const b = await pageImage(elements[i], signal);
    const image = await pdf.embedPng(await b.arrayBuffer());
    const page = pdf.addPage([960, 540]);
    page.drawImage(image, { x: 0, y: 0, width: 960, height: 540 });
    addInvisibleText(pdf, page, positionedText(elements[i]), 960 / elements[i].clientWidth);
  }
  signal.throwIfAborted();
  return new Blob([(await pdf.save()) as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
}
