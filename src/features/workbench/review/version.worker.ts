import type { Job } from './plan';
self.onmessage = async ({ data }: MessageEvent<Job>) => {
  try {
    const result =
      data.ext === 'pdf'
        ? await (await import('./pdf')).pdf(data)
        : await (await import('./native')).native(data);
    self.postMessage({ result });
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : 'Cannot combine these files.' });
  }
};
