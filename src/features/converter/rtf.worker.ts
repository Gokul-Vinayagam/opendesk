import { readRichRtf } from './richRtf';
self.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
  try {
    self.postMessage({ result: readRichRtf(new TextDecoder('windows-1252').decode(data)) });
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : 'Could not open RTF.' });
  }
};
