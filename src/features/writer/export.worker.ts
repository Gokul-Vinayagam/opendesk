import { docxExport } from './docxExport';
import type { WriterDocument } from './model';
self.onmessage = async ({
  data,
}: MessageEvent<{ doc: WriterDocument; options?: import('./desk/wordReview').ReviewExport }>) => {
  try {
    self.postMessage({ blob: await docxExport(data.doc, data.options) });
  } catch {
    self.postMessage({
      error:
        'This document could not be exported to DOCX. Try fewer or smaller images; your local document is unchanged.',
    });
  }
};
