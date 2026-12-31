import { transform, type Request } from './transform';
self.onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    self.postMessage({ result: await transform(data) });
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : 'Unable to make this copy.' });
  }
};
