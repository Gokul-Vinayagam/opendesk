import { PDFDocument } from 'pdf-lib';
import { Document, Packer, Paragraph, TextRun } from 'docx';
import { getAsset } from './assets';
import { addInvisibleText } from './invisibleText';
import { pageText, type OcrProject } from './types';
export type ExportFormat = 'pdf' | 'txt' | 'json' | 'docx';
self.onmessage = async ({ data }: MessageEvent<{ project: OcrProject; format: ExportFormat }>) => {
  try {
    const pages = data.project.pages.filter((page) => page.selected);
    if (!pages.length || pages.some((p) => !p.image || !p.lines))
      throw new Error('Recognize every selected page before exporting.');
    let blob: Blob;
    if (
      data.format === 'pdf' &&
      !pages.some((page) => page.lines?.some((line) => line.text.trim()))
    )
      throw new Error(
        'No recognized text to export as a searchable PDF. Review the scan and try recognition again.',
      );
    if (data.format === 'txt')
      blob = new Blob([pages.map(pageText).join('\n\n\f\n')], { type: 'text/plain;charset=utf-8' });
    else if (data.format === 'json')
      blob = new Blob(
        [
          JSON.stringify(
            {
              version: 1,
              languages: data.project.languages,
              coordinateSpace: 'processed image pixels, origin top-left',
              pages: pages.map((page) => ({ ...page, source: undefined, image: undefined })),
            },
            null,
            2,
          ),
        ],
        { type: 'application/json' },
      );
    else if (data.format === 'docx')
      blob = await Packer.toBlob(
        new Document({
          sections: pages.map((page) => ({
            children: (page.lines ?? []).map(
              (line) => new Paragraph({ children: [new TextRun(line.text)] }),
            ),
          })),
        }),
      );
    else {
      if (pages.reduce((sum, p) => sum + (p.width ?? 0) * (p.height ?? 0), 0) > 120_000_000)
        throw new Error(
          'This PDF export exceeds the 120 megapixel safety limit. Select fewer pages and export in batches.',
        );
      const pdf = await PDFDocument.create();
      for (const [i, item] of pages.entries()) {
        const image = await pdf.embedPng(await (await getAsset(item.image!)).arrayBuffer());
        const scale = 0.5;
        const page = pdf.addPage([image.width * scale, image.height * scale]);
        page.drawImage(image, { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() });
        addInvisibleText(pdf, page, item.lines ?? [], scale);
        self.postMessage({ progress: (i + 1) / pages.length });
      }
      blob = new Blob([new Uint8Array(await pdf.save())], { type: 'application/pdf' });
    }
    self.postMessage({ blob });
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : 'Export failed. Try fewer pages.',
    });
  }
};
