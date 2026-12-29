// A single idle worker per tool. Concurrent requests receive separate instances.
export function idleWorker(factory: () => Worker) {
  let idle: Worker | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function acquire() {
    const worker = idle;
    idle = undefined;
    clearTimeout(timer);
    return worker ?? factory();
  }
  function release(worker: Worker) {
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

  return { acquire, release };
}
