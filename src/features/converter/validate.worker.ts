import { PDFDocument } from 'pdf-lib';
import { strFromU8 } from 'fflate';
import { unpack } from './archive';
import { rtfText } from './rtf';
self.onmessage = async ({ data }: MessageEvent<{ blob: Blob; extension: string }>) => {
  try {
    const bytes = new Uint8Array(await data.blob.arrayBuffer());
    if (!bytes.length && data.extension !== 'txt')
      throw new Error('The converter produced an empty file.');
    const ext = data.extension;
    if (ext === 'pdf') {
      const doc = await PDFDocument.load(bytes);
      if (!doc.getPageCount()) throw new Error('PDF has no pages.');
    } else if (['docx', 'xlsx', 'odt', 'ods', 'zip'].includes(ext)) {
      const entries = unpack(bytes, 4000, 120_000_000);
      const key =
        ext === 'docx'
          ? 'word/document.xml'
          : ext === 'xlsx'
            ? 'xl/workbook.xml'
            : ext === 'odt' || ext === 'ods'
              ? 'content.xml'
              : undefined;
      if (key && !entries[key]) throw new Error('Required document structure is missing.');
    } else if (ext === 'json') JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    else if (ext === 'rtf') rtfText(strFromU8(bytes));
    else if (ext === 'png' && !(bytes[0] === 137 && bytes[1] === 80))
      throw new Error('Invalid PNG output.');
    else if (ext === 'jpg' && !(bytes[0] === 255 && bytes[1] === 216))
      throw new Error('Invalid JPEG output.');
    else if (ext === 'webp' && new TextDecoder().decode(bytes.slice(8, 12)) !== 'WEBP')
      throw new Error('Invalid WebP output.');
    else if (ext === 'bmp' && !(bytes[0] === 66 && bytes[1] === 77))
      throw new Error('Invalid BMP output.');
    self.postMessage({ result: true });
  } catch (e) {
    self.postMessage({
      error: 'Output validation failed: ' + (e instanceof Error ? e.message : 'invalid output'),
    });
  }
};
