import { pack, unpack } from '../converter/archive';
import type { Parts } from './preserve';
self.onmessage = ({ data }: MessageEvent<Parts>) => {
  try {
    const names = Object.keys(data);
    if (names.reduce((sum, name) => sum + data[name].length, 0) > 60_000_000)
      throw new Error('The edited package exceeds the 60 MB expansion limit.');
    const bytes = pack(names.map((name) => ({ name, data: data[name] })));
    if (bytes.length > 30_000_000) throw new Error('The edited presentation exceeds 30 MB.');
    const check = unpack(bytes, 4000, 60_000_000);
    for (const name of names) {
      const original = data[name],
        copy = check[name];
      if (!copy || copy.length !== original.length || copy.some((byte, i) => original[i] !== byte))
        throw new Error('Copy verification failed. The original is unchanged.');
    }
    self.postMessage({ result: bytes });
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : 'Could not save the copy.',
    });
  }
};
