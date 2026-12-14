import { docxExport } from './docxExport';
import type { WriterDocument } from './model';
self.onmessage = async ({ data }: MessageEvent<WriterDocument>) => {
  try {
    self.postMessage({ blob: await docxExport(data) });
  } catch {
    self.postMessage({
      error:
        'This document could not be exported to DOCX. Try fewer or smaller images; your local document is unchanged.',
    });
  }
};
