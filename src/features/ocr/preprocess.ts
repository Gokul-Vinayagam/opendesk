import type { Processing } from './types';
export interface Raster {
  blob: Blob;
  width: number;
  height: number;
}
export function preprocess(
  blob: Blob,
  settings: Processing,
  signal: AbortSignal,
  maxPixels = 12_000_000,
): Promise<Raster> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./preprocess.worker.ts', import.meta.url), {
      type: 'module',
    });
    const done = () => {
      worker.terminate();
      signal.removeEventListener('abort', cancel);
    };
    const cancel = () => {
      done();
      reject(new DOMException('Cancelled', 'AbortError'));
    };
    signal.addEventListener('abort', cancel, { once: true });
    worker.onmessage = ({ data }: MessageEvent<Raster & { error?: string }>) => {
      done();
      if (data.error) reject(new Error(data.error));
      else resolve(data);
    };
    worker.onerror = () => {
      done();
      reject(
        new Error(
          'Your browser could not process this image. Try a smaller image or a current browser.',
        ),
      );
    };
    worker.postMessage({ blob, settings, maxPixels });
  });
}
