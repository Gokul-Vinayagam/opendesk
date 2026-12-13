import { PDFDocument } from 'pdf-lib';
import { addInvisibleText } from '../ocr/invisibleText';
import type { OcrLine } from '../ocr/types';
self.onmessage = async ({
  data,
}: MessageEvent<{
  pages: { bytes: ArrayBuffer; lines: OcrLine[] }[];
  width: number;
  height: number;
  title: string;
}>) => {
  try {
    const doc = await PDFDocument.create();
    doc.setTitle(data.title);
    for (const image of data.pages) {
      const page = doc.addPage([data.width * 0.75, data.height * 0.75]);
      page.drawImage(await doc.embedPng(image.bytes), {
        x: 0,
        y: 0,
        width: page.getWidth(),
        height: page.getHeight(),
      });
      addInvisibleText(doc, page, image.lines, 0.75);
    }
    self.postMessage({
      blob: new Blob([new Uint8Array(await doc.save())], { type: 'application/pdf' }),
    });
  } catch {
    self.postMessage({
      error: 'PDF export ran out of resources. Try a smaller document or fewer images.',
    });
  }
};
