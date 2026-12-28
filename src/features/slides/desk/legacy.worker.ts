import { recoverPpt } from './legacy';
self.onmessage = ({ data }: { data: { bytes: ArrayBuffer; name: string } }) => {
  try {
    self.postMessage({ result: recoverPpt(new Uint8Array(data.bytes), data.name) });
  } catch {
    self.postMessage({
      error:
        'Cannot recover editable text from this PPT. Open an unencrypted PowerPoint 97–2003 file with text, or save it as PPTX.',
    });
  }
};
