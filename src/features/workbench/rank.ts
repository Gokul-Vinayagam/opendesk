import { idleWorker } from '../converter/idleWorker';
const pool = idleWorker(
  () => new Worker(new URL('./analyze.worker.ts', import.meta.url), { type: 'module' }),
);
export async function rankText(text: string, query: string, mode: number, signal: AbortSignal) {
  const { workerRequest } = await import('../converter/worker');
  return workerRequest<string>(pool.acquire, { text, query, mode }, signal, () => {}, pool.release);
}
