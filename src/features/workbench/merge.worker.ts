import { mergeBatch, type MergeJob } from './mergeBatch';
self.onmessage = async ({ data }: MessageEvent<MergeJob>) => {
  try {
    const result = await mergeBatch(data, (progress) => self.postMessage({ progress }));
    self.postMessage({ result }, { transfer: [result] });
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : 'Cannot prepare the batch.' });
  }
};
