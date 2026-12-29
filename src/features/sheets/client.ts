import { acquire, release } from './calculateWorker';
import { workerRequest } from '../converter/worker';
export function sheetTask<T>(payload: unknown, signal: AbortSignal) {
  const timeout = new AbortController();
  const cancel = () => timeout.abort(signal.reason);
  signal.addEventListener('abort', cancel, { once: true });
  if (signal.aborted) cancel();
  const timer = setTimeout(
    () =>
      timeout.abort(
        new Error('This workbook took too long. Reduce its size or formula complexity and retry.'),
      ),
    30000,
  );
  const calculate =
    !!payload && typeof payload === 'object' && 'mode' in payload && payload.mode === 'calculate';
  return workerRequest<T>(
    calculate
      ? acquire
      : () => new Worker(new URL('./sheets.worker.ts', import.meta.url), { type: 'module' }),
    payload,
    timeout.signal,
    () => {},
    calculate ? release : undefined,
  )
    .catch((e: unknown) => {
      if (timeout.signal.aborted && !signal.aborted)
        throw new Error(
          'This workbook exceeded the 30-second processing limit. Reduce its size or formula complexity.',
        );
      throw e;
    })
    .finally(() => {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
    });
}
