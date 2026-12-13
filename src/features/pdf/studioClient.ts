import type { StudioTask, StudioResult } from './studioTypes';
export function studioTask(task: StudioTask, signal: AbortSignal): Promise<StudioResult> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./studio.worker.ts', import.meta.url), { type: 'module' });
    const finish = () => {
      worker.terminate();
      signal.removeEventListener('abort', abort);
    };
    const abort = () => {
      finish();
      reject(new DOMException('Operation cancelled.', 'AbortError'));
    };
    if (signal.aborted) {
      abort();
      return;
    }
    signal.addEventListener('abort', abort, { once: true });
    worker.onmessage = ({ data }: MessageEvent<{ result: StudioResult; error?: string }>) => {
      finish();
      if (data.error) reject(new Error(data.error));
      else resolve(data.result);
    };
    worker.onerror = () => {
      finish();
      reject(new Error('PDF worker failed. Your original is unchanged.'));
    };
    const transfer = task.kind === 'raster' ? task.pages.map((p) => p.image) : [task.input];
    worker.postMessage(task, transfer);
  });
}
export async function studioBytes(task: StudioTask, signal: AbortSignal) {
  const result = await studioTask(task, signal);
  if (!(result instanceof ArrayBuffer)) throw new Error('Unexpected PDF output.');
  return result;
}
