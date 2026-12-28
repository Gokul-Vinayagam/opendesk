import { saveAsset, getAsset, deleteAsset } from './assets';
import { defaults, type OcrPage } from './types';
import { abortable } from './cancel';
export const inputTypes = '.pdf,.png,.jpg,.jpeg,.webp,.bmp';
export async function importSource(
  file: Blob,
  name: string,
  signal: AbortSignal,
): Promise<OcrPage[]> {
  if (file.size > 100 * 1024 * 1024)
    throw new Error(
      'This source exceeds the 100 MB import limit. Split a PDF into smaller files in PDF Studio first.',
    );
  let count = 1;
  if (/\.pdf$/i.test(name) || file.type === 'application/pdf') {
    const { getDocument } = await import('../../lib/pdfRenderer');
    signal.throwIfAborted();
    const task = getDocument({ data: await file.arrayBuffer() });
    const cancel = () => {
      void task.destroy();
    };
    signal.addEventListener('abort', cancel, { once: true });
    try {
      count = (await task.promise).numPages;
    } catch {
      throw new Error(
        'Cannot import this PDF. It may be damaged or password-protected. Unlock a copy in PDF Studio first.',
      );
    } finally {
      signal.removeEventListener('abort', cancel);
      void task.destroy();
    }
  } else {
    if (!/\.(png|jpe?g|webp|bmp)$/i.test(name))
      throw new Error('Choose PDF, PNG, JPEG, WebP or BMP files.');
    const bitmap = await createImageBitmap(file);
    bitmap.close();
  }
  signal.throwIfAborted();
  const source = await saveAsset(file);
  if (signal.aborted) {
    await deleteAsset(source);
    signal.throwIfAborted();
  }
  return Array.from({ length: count }, (_, index) => ({
    id: crypto.randomUUID(),
    source,
    name,
    number: index + 1,
    selected: true,
    settings: { ...defaults },
  }));
}
async function renderPage(page: OcrPage, signal: AbortSignal, maxPixels: number): Promise<Blob> {
  const source = await getAsset(page.source);
  signal.throwIfAborted();
  if (!/\.pdf$/i.test(page.name) && source.type !== 'application/pdf') return source;
  const { getDocument } = await import('../../lib/pdfRenderer');
  signal.throwIfAborted();
  const task = getDocument({ data: await source.arrayBuffer() });
  const cancel = () => {
    void task.destroy();
  };
  signal.addEventListener('abort', cancel, { once: true });
  try {
    const pdf = await abortable(task.promise, signal);
    const p = await abortable(pdf.getPage(page.number), signal);
    const size = p.getViewport({ scale: 1 });
    const scale = Math.min(2, Math.sqrt(maxPixels / (size.width * size.height)));
    const viewport = p.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    try {
      await abortable(p.render({ canvas, viewport }).promise, signal);
      signal.throwIfAborted();
      return await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error('Could not render this page.'))),
          'image/png',
        ),
      );
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  } finally {
    signal.removeEventListener('abort', cancel);
    void task.destroy();
  }
}

// Serialize PDF loading/rasterization; thumbnails must not open six large PDFs at once.
let rendering = Promise.resolve();
export function renderSource(
  page: OcrPage,
  signal: AbortSignal,
  maxPixels = 12_000_000,
): Promise<Blob> {
  const result = rendering.then(() => {
    signal.throwIfAborted();
    return abortable(renderPage(page, signal, maxPixels), signal);
  });
  rendering = result.then(
    () => {},
    () => {},
  );
  return result;
}
