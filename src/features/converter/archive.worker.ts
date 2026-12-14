import { pack, unpack } from './archive';
self.onmessage = ({
  data,
}: MessageEvent<{
  mode: 'pack' | 'unpack';
  files?: { name: string; data: Uint8Array }[];
  data?: ArrayBuffer;
}>) => {
  try {
    self.postMessage({
      result: data.mode === 'pack' ? pack(data.files ?? []) : unpack(data.data!),
    });
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : 'Archive failed.' });
  }
};
