export async function rankText(text: string, query: string, mode: number, signal: AbortSignal) {
  const { workerRequest } = await import('../converter/worker');
  return workerRequest<string>(
    () => new Worker(new URL('./analyze.worker.ts', import.meta.url), { type: 'module' }),
    { text, query, mode },
    signal,
    () => {},
  );
}
