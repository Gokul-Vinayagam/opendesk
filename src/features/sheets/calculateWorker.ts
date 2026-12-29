import { idleWorker } from '../converter/idleWorker';
export const { acquire, release } = idleWorker(
  () => new Worker(new URL('./sheets.worker.ts', import.meta.url), { type: 'module' }),
);
