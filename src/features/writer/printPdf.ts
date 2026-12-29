import { PDFDocument } from 'pdf-lib';
import { addInvisibleText } from '../ocr/invisibleText';
import type { OcrLine } from '../ocr/types';
import { printSheets } from './printOrder';
export interface PrintJob {
  title: string;
  width: number;
  height: number;
  pages: { image: Blob; lines: OcrLine[] }[];
  perSheet: number;
}
export async function printPdf(
  { title, width, height, pages, perSheet }: PrintJob,
  progress: (s: string) => void,
) {
  if (!pages.length || pages.length > 150) throw Error('Select 1–150 pages.');
  const layout = printSheets(
    pages.map((_, i) => i),
    perSheet,
    width,
    height,
  );
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  const w = layout.width / layout.columns,
    h = layout.height / layout.rows,
    scale = Math.min(w / width, h / height);
  for (const [i, sheet] of layout.sheets.entries()) {
    progress('Creating PDF sheet ' + (i + 1) + ' of ' + layout.sheets.length);
    const page = doc.addPage([layout.width * 0.75, layout.height * 0.75]);
    for (const [slot, index] of sheet.entries()) {
      const { image, lines } = pages[index];
      const x = (slot % layout.columns) * w + (w - width * scale) / 2,
        y = Math.floor(slot / layout.columns) * h + (h - height * scale) / 2;
      page.drawImage(await doc.embedPng(new Uint8Array(await image.arrayBuffer())), {
        x: x * 0.75,
        y: (layout.height - y - height * scale) * 0.75,
        width: width * scale * 0.75,
        height: height * scale * 0.75,
      });
      const positioned = lines.map((line) => ({
        ...line,
        box: {
          x0: x + scale * line.box.x0,
          y0: y + scale * line.box.y0,
          x1: x + scale * line.box.x1,
          y1: y + scale * line.box.y1,
        },
      }));
      addInvisibleText(doc, page, positioned, 0.75);
    }
  }
  return new Blob([new Uint8Array(await doc.save())], { type: 'application/pdf' });
}
