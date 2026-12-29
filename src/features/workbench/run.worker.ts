import { parseExtension, applyExtension } from './extensions';
self.onmessage = ({
  data,
}: {
  data: { text: string; raw: string; terms?: string; pairs?: string };
}) => {
  try {
    if (typeof data.text !== 'string' || data.text.length > 200000 || data.raw.length > 4096)
      throw Error('Use a shorter input or extension.');
    self.postMessage({
      result: applyExtension(data.text, parseExtension(data.raw), data.terms, data.pairs),
    });
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : 'Invalid extension.' });
  }
};
