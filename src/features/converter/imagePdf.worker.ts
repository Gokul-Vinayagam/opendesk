import { PDFDocument } from 'pdf-lib';
self.onmessage = async ({ data }: MessageEvent<{ images: Blob[] }>) => {
  try {
    if (!data.images.length || data.images.length > 100)
      throw new Error('Image PDF export supports 1–100 pages.');
    const doc = await PDFDocument.create();
    for (const [i, blob] of data.images.entries()) {
      self.postMessage({ progress: `Building PDF page ${i + 1} of ${data.images.length}` });
      const image = await doc.embedPng(await blob.arrayBuffer());
      const page = doc.addPage([image.width * 0.75, image.height * 0.75]);
      page.drawImage(image, { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() });
    }
    const bytes = await doc.save();
    self.postMessage({
      result: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }),
    });
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : 'Image PDF export failed.' });
  }
};
