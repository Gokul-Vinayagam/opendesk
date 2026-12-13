import { downloadFile, putFile, type StoredFile } from '../../lib/storage';
import type { OcrProject } from './types';
import type { ExportFormat } from './export.worker';
export type { ExportFormat } from './export.worker';
export async function exportProject(
  project: OcrProject,
  format: ExportFormat,
  signal: AbortSignal,
  progress: (fraction: number) => void,
): Promise<StoredFile> {
  signal.throwIfAborted();
  const blob = await new Promise<Blob>((resolve, reject) => {
    const worker = new Worker(new URL('./export.worker.ts', import.meta.url), { type: 'module' });
    const cleanup = () => {
      worker.terminate();
      signal.removeEventListener('abort', cancel);
    };
    const cancel = () => {
      cleanup();
      reject(new DOMException('Cancelled', 'AbortError'));
    };
    signal.addEventListener('abort', cancel, { once: true });
    worker.onmessage = ({
      data,
    }: MessageEvent<{ blob?: Blob; error?: string; progress?: number }>) => {
      if (data.progress !== undefined) progress(data.progress);
      if (data.blob) {
        cleanup();
        resolve(data.blob);
      }
      if (data.error) {
        cleanup();
        reject(new Error(data.error));
      }
    };
    worker.onerror = () => {
      cleanup();
      reject(new Error('Export ran out of resources. Select fewer pages and retry.'));
    };
    worker.postMessage({ project, format });
  });
  signal.throwIfAborted();
  const file: StoredFile = {
    id: crypto.randomUUID(),
    name: project.name.replace(/\.[^.]+$/, '') + '-ocr.' + format,
    type: blob.type,
    size: blob.size,
    blob,
    starred: false,
    updatedAt: Date.now(),
  };
  try {
    await putFile(file);
  } catch {
    downloadFile(file);
    throw new Error(
      'Export downloaded, but local storage is full. Keep the downloaded backup and free some browser storage.',
    );
  }
  downloadFile(file);
  return file;
}
