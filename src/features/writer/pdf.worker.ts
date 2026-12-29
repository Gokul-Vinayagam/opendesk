import { printPdf, type PrintJob } from './printPdf';
self.onmessage = async ({ data }: MessageEvent<PrintJob>) => {
  try {
    const result = await printPdf(data, (progress) => self.postMessage({ progress }));
    self.postMessage({ result });
  } catch {
    self.postMessage({
      error: 'Could not assemble the PDF. Try a smaller selection or fewer images.',
    });
  }
};
