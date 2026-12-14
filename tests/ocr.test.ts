import { abortable } from '../src/features/ocr/cancel';
import { ocrError } from '../src/features/ocr/engine';
import { describe, expect, it } from 'vitest';
import { PDFDocument, PDFDict, PDFName, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import {
  correctPage,
  defaults,
  pageText,
  corrected,
  languages,
  type OcrPage,
} from '../src/features/ocr/types';
import { saveAsset, getAsset, deleteAsset } from '../src/features/ocr/assets';
import { addInvisibleText } from '../src/features/ocr/invisibleText';
const source: OcrPage = {
  id: 'page',
  source: 'source',
  name: 'scan.png',
  number: 1,
  selected: true,
  settings: defaults,
  width: 600,
  height: 400,
  lines: [
    {
      text: 'Original',
      original: 'Original',
      box: { x0: 40, y0: 30, x1: 300, y1: 60 },
      confidence: 85,
      words: [],
      block: 0,
      paragraph: 0,
    },
  ],
};
describe('OCR persistence and exports', () => {
  it('reports cancellation when an aborted response body rejects with TypeError', () => {
    expect(ocrError(new TypeError('Response body stream errored'), true)).toMatch(/^Cancelled\./);
    expect(ocrError(new TypeError('Response body stream errored'))).toMatch(
      /could not be processed/,
    );
  });
  it('cancels a worker operation even when its underlying promise never settles', async () => {
    const controller = new AbortController();
    const pending = abortable(new Promise<never>(() => {}), controller.signal);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });
  it('retains recognized text, confidence and positions when corrected', () => {
    const result = correctPage(source, 'Corrected\nNew line');
    expect(pageText(result)).toBe('Corrected\nNew line');
    expect(result.lines?.[0].box).toEqual(source.lines?.[0].box);
    expect(result.lines?.[0].original).toBe('Original');
    expect(result.lines?.[1].box.y1).toBe(400);
    expect(corrected(result)).toBe(true);
    expect(pageText(source)).toBe('Original');
    expect(Object.keys(languages)).toHaveLength(22);
  });
  it('stores page assets without mutating their originals', async () => {
    const original = new Blob(['source'], { type: 'image/png' });
    const id = await saveAsset(original);
    expect(await (await getAsset(id)).text()).toBe('source');
    const second = await saveAsset(new Blob(['processed']));
    expect(await (await getAsset(id)).text()).toBe('source');
    await deleteAsset(second);
    await expect(getAsset(second)).rejects.toThrow(/missing/);
  });
  it('builds invisible Unicode text with explicit mappings and no visible glyph artwork', async () => {
    const doc = await PDFDocument.create();
    const p = doc.addPage([300, 200]);
    addInvisibleText(doc, p, correctPage(source, 'தமிழ் हिंदी Ω 🧾').lines!, 0.5);
    const loaded = await PDFDocument.load(await doc.save());
    const fonts = loaded.getPage(0).node.Resources()!.lookup(PDFName.of('Font'), PDFDict);
    const font = fonts.lookup(fonts.keys()[0], PDFDict);
    expect(font.get(PDFName.of('Subtype'))?.toString()).toBe('/Type3');
    const cmap = font.lookup(PDFName.of('ToUnicode'));
    if (!(cmap instanceof PDFRawStream)) throw new Error('Missing Unicode map');
    const map = new TextDecoder().decode(decodePDFRawStream(cmap).decode());
    expect(map).toContain('0ba4');
    expect(map).toContain('d83eddfe');
    const chars = font.lookup(PDFName.of('CharProcs'), PDFDict);
    const glyph = chars.lookup(chars.keys()[0]);
    if (!(glyph instanceof PDFRawStream)) throw new Error('Missing glyph');
    expect(new TextDecoder().decode(decodePDFRawStream(glyph).decode())).toBe('1000 0 d0');
  });
});
