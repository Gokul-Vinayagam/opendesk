// Retain one clean, idle calculation worker for quick successive edits.
// A concurrent request gets its own instance. Faulted and cancelled workers are discarded.
let idle: Worker | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
export function acquire() {
  const worker = idle;
  idle = undefined;
  clearTimeout(timer);
  return worker ?? new Worker(new URL('./sheets.worker.ts', import.meta.url), { type: 'module' });
}
export function release(worker: Worker) {
  if (idle) {
    worker.terminate();
    return;
  }
  worker.onmessage = null;
  worker.onerror = null;
  idle = worker;
  timer = setTimeout(() => {
    if (idle === worker) {
      idle = undefined;
      worker.terminate();
    }
  }, 30000);
}
