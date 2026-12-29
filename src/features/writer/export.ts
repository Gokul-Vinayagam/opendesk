import { downloadFile, putFile, type StoredFile } from '../../lib/storage';
import { plainText, type WriterDocument } from './model';
export type WriterFormat = 'docx' | 'html' | 'txt' | 'pdf' | 'md' | 'rtf' | 'odt';
export async function exportDocx(
  doc: WriterDocument,
  signal: AbortSignal,
  options?: import('./desk/wordReview').ReviewExport,
): Promise<Blob> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./export.worker.ts', import.meta.url), { type: 'module' });
    const done = () => {
      worker.terminate();
      signal.removeEventListener('abort', cancel);
    };
    const cancel = () => {
      done();
      reject(new DOMException('Cancelled', 'AbortError'));
    };
    signal.addEventListener('abort', cancel, { once: true });
    worker.onmessage = ({ data }: MessageEvent<{ blob?: Blob; error?: string }>) => {
      done();
      if (data.blob) resolve(data.blob);
      else reject(new Error(data.error));
    };
    worker.onerror = () => {
      done();
      reject(new Error('DOCX export failed. Your local document is unchanged.'));
    };
    worker.postMessage({ doc, options });
  });
}
export function htmlExport(doc: WriterDocument, html: string): Blob {
  const title = doc.name.replace(/[<>&"]/g, '');
  return new Blob(
    [
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title><style>body{font-family:Arial,sans-serif;line-height:1.5;max-width:800px;margin:40px auto}table{border-collapse:collapse;width:100%}td,th{border:1px solid #777;padding:8px}img{max-width:100%}aside{border:1px solid #777;padding:16px}[data-page-break],[data-section-break]{break-after:page}sup{font-size:.75em}</style></head><body>${html}</body></html>`,
    ],
    { type: 'text/html' },
  );
}
export const textExport = (doc: WriterDocument) =>
  new Blob([plainText(doc.body)], { type: 'text/plain;charset=utf-8' });
export async function deliver(doc: WriterDocument, format: WriterFormat, blob: Blob) {
  const file: StoredFile = {
    id: crypto.randomUUID(),
    name: doc.name + '.' + format,
    type: blob.type,
    size: blob.size,
    blob,
    updatedAt: Date.now(),
    starred: false,
  };
  try {
    await putFile(file);
  } catch {
    downloadFile(file);
    throw new Error(
      'Downloaded the export, but local storage is full. Keep the downloaded backup.',
    );
  }
  downloadFile(file);
  return file;
}
