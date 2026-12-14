export function workerRequest<T>(
  create: () => Worker,
  payload: unknown,
  signal: AbortSignal,
  progress: (message: string) => void,
): Promise<T> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const worker = create();
    const done = () => {
      worker.terminate();
      signal.removeEventListener('abort', cancel);
    };
    const cancel = () => {
      done();
      reject(new DOMException('Conversion cancelled', 'AbortError'));
    };
    signal.addEventListener('abort', cancel, { once: true });
    worker.onmessage = ({
      data,
    }: MessageEvent<{ result?: T; error?: string; progress?: string }>) => {
      if (data.progress) {
        progress(data.progress);
        return;
      }
      done();
      if (data.error) reject(new Error(data.error));
      else resolve(data.result as T);
    };
    worker.onerror = () => {
      done();
      reject(
        new Error(
          'Conversion could not finish. The source is unchanged. Try a smaller supported file.',
        ),
      );
    };
    worker.postMessage(payload);
  });
}
