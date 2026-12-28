import { unpack } from '../converter/archive';
self.onmessage = (e: MessageEvent<ArrayBuffer>) => {
  try {
    if (e.data.byteLength > 30_000_000) throw new Error('Presentation import is limited to 30 MB.');
    const result = unpack(e.data, 4000, 60_000_000);
    self.postMessage({ result });
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : 'Cannot read presentation.',
    });
  }
};
