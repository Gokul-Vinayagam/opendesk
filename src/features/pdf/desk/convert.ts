import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { workerRequest } from '../../converter/worker';
import { downloadFile, importFiles } from '../../../lib/storage';
import type { Studio } from '../useStudio';
import { rebuild } from '../raster';
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export async function renderPage(page: PDFPageProxy, signal: AbortSignal, scale = 1.6) {
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({
    scale: Math.min(
      scale,
      Math.sqrt(6000000 / base.width / base.height),
      6000 / Math.max(base.width, base.height),
    ),
  });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const job = page.render({ canvas, viewport });
  const cancel = () => job.cancel();
  signal.addEventListener('abort', cancel, { once: true });
  try {
    await job.promise;
    signal.throwIfAborted();
    return canvas;
  } finally {
    signal.removeEventListener('abort', cancel);
  }
}
export async function pageRows(pdf: PDFDocumentProxy, index: number) {
  const p = await pdf.getPage(index + 1);
  const data = await p.getTextContent();
  const items = data.items.flatMap((v) =>
    'str' in v && v.str.trim()
      ? [
          {
            x: v.transform[4] as number,
            y: v.transform[5] as number,
            text: v.str.trim(),
            width: v.width,
          },
        ]
      : [],
  );
  if (items.length > 40000) throw Error('PDF: This page has too many text objects.');
  const lines: (typeof items)[] = [];
  for (const v of items.sort((a, b) => b.y - a.y)) {
    const last = lines.at(-1);
    if (last && Math.abs(last[0].y - v.y) < 3) last.push(v);
    else lines.push([v]);
  }
  return lines.map((line) => {
    const cells: string[] = [];
    let end = -Infinity;
    for (const v of line.sort((a, b) => a.x - b.x)) {
      if (v.x - end > 7) cells.push(v.text);
      else cells[cells.length - 1] += ' ' + v.text;
      end = v.x + v.width;
    }
    return cells;
  });
}
export type RenderData = { kind: string; rows: string[][][]; images: string[]; sizes: number[][] };
export const conversions = [
  'PDF to Word',
  'PDF to Excel',
  'PDF to PPT',
  'PDF to image',
  'PDF to TXT',
  'To scanned PDF',
  'Remove hidden data',
  'Smart enhance',
  'Straighten pages',
  'Extract table',
  'Extract text',
];
export function convert(s: Studio, kind: string, indices: number[], angle: number) {
  const pdf = s.pdf!;
  if (
    ['To scanned PDF', 'Remove hidden data', 'Smart enhance', 'Straighten pages'].includes(kind)
  ) {
    s.produce(kind === 'Remove hidden data' ? 'clean' : 'scanned', (signal, progress) =>
      rebuild(
        pdf,
        kind === 'Smart enhance' ? 'enhance' : kind === 'Straighten pages' ? 'straighten' : 'clean',
        [],
        signal,
        progress,
        angle,
      ),
    );
    return;
  }
  void s.run(async (signal) => {
    if (indices.length > 150) throw Error('PDF: Export at most 150 pages at once.');
    const data: RenderData = { kind, rows: [], images: [], sizes: [] };
    let bytes = 0;
    for (const [i, n] of indices.entries()) {
      signal.throwIfAborted();
      s.status('Reading page ' + (i + 1) + ' of ' + indices.length);
      if (kind === 'PDF to PPT' || kind === 'PDF to image') {
        const canvas = await renderPage(await pdf.getPage(n + 1), signal);
        const url = canvas.toDataURL(kind === 'PDF to PPT' ? 'image/jpeg' : 'image/png', 0.94);
        if (!url.startsWith('data:image/')) throw Error('PDF: Cannot render page ' + (n + 1));
        bytes += url.length;
        data.images.push(url);
        data.sizes.push([canvas.width, canvas.height]);
        canvas.width = canvas.height = 0;
      } else {
        const rows = await pageRows(pdf, n);
        bytes += JSON.stringify(rows).length * 2;
        data.rows.push(rows);
      }
      if (bytes > 75000000) throw Error('PDF: Export fewer pages at a time.');
    }
    if (!data.images.length && data.rows.some((rows) => !rows.length))
      throw Error('PDF: Some pages have no text. Use OCR Studio or select pages with text.');
    if (kind === 'Extract table' && !data.rows.some((rows) => rows.some((row) => row.length > 1)))
      throw Error('PDF: No separated text columns detected. Try OCR Studio.');
    s.status('Creating ' + kind + '…');
    const { blob, ext } = await workerRequest<{ blob: Blob; ext: string }>(
      () => new Worker(new URL('./convert.worker.ts', import.meta.url), { type: 'module' }),
      data,
      signal,
      s.status,
    );
    if (!blob.size) throw Error('PDF: Empty export.');
    const name = s.fileName.replace(/\.pdf$/i, '') + '-export.' + ext;
    const [result] = await importFiles([new File([blob], name, { type: blob.type })]);
    downloadFile(result);
    s.status('');
    s.report('Saved ' + name + ' in All files.');
  });
}
