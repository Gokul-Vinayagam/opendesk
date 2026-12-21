import type { RenderData } from './convert';
import { pack } from '../../converter/archive';
async function convert({ kind, rows, images, sizes }: RenderData) {
  if (kind === 'PDF to Word') {
    const { Document, Packer, Paragraph } = await import('docx');
    const doc = new Document({
      sections: rows.map((lines) => ({
        children: lines.map((row) => new Paragraph(row.join('\t'))),
      })),
    });
    return { ext: 'docx', blob: await Packer.toBlob(doc) };
  }
  if (kind === 'PDF to Excel' || kind === 'Extract table') {
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    rows.forEach((lines, i) =>
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(lines), 'Page ' + (i + 1)),
    );
    const data = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    return {
      ext: 'xlsx',
      blob: new Blob([data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
    };
  }
  if (kind === 'PDF to PPT') {
    const { default: Pptx } = await import('pptxgenjs');
    const deck = new Pptx();
    deck.layout = 'LAYOUT_WIDE';
    images.forEach((data, i) => {
      const [w, h] = sizes[i],
        k = Math.min(13.333 / w, 7.5 / h);
      deck
        .addSlide()
        .addImage({ data, x: (13.333 - w * k) / 2, y: (7.5 - h * k) / 2, w: w * k, h: h * k });
    });
    const bytes = await deck.write({ outputType: 'arraybuffer' });
    if (!(bytes instanceof ArrayBuffer)) throw Error();
    return {
      ext: 'pptx',
      blob: new Blob([bytes], {
        type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      }),
    };
  }
  if (kind === 'PDF to image') {
    const files = images.map((s, i) => ({
      name: 'page-' + (i + 1) + '.png',
      data: Uint8Array.from(atob(s.split(',')[1]), (c) => c.charCodeAt(0)),
    }));
    if (files.length === 1)
      return { ext: 'png', blob: new Blob([files[0].data], { type: 'image/png' }) };
    return { ext: 'zip', blob: new Blob([pack(files).slice()], { type: 'application/zip' }) };
  }
  return {
    ext: 'txt',
    blob: new Blob(
      [rows.map((lines) => lines.map((row) => row.join('\t')).join('\n')).join('\n\f\n')],
      { type: 'text/plain;charset=utf-8' },
    ),
  };
}
self.onmessage = async ({ data }: MessageEvent<RenderData>) => {
  try {
    self.postMessage({ result: await convert(data) });
  } catch {
    self.postMessage({ error: 'PDF: Unable to export. Try fewer pages.' });
  }
};
