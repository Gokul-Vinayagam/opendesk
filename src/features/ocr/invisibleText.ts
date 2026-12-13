import {
  PDFDocument,
  PDFName,
  PDFHexString,
  PDFPage,
  beginText,
  endText,
  setFontAndSize,
  setTextMatrix,
  setTextRenderingMode,
  showText,
  TextRenderingMode,
} from 'pdf-lib';
import type { OcrLine } from './types';
// Type 3 glyphs contain no artwork. Explicit ToUnicode maps provide Unicode
// selection/search without substituting missing glyphs or downloading fonts.
const utf16 = (value: string) =>
  Array.from({ length: value.length }, (_, i) =>
    value.charCodeAt(i).toString(16).padStart(4, '0'),
  ).join('');
export function addInvisibleText(doc: PDFDocument, page: PDFPage, lines: OcrLine[], scale: number) {
  for (const line of lines) {
    const characters = Array.from(line.text);
    if (!characters.length) continue;
    const size = Math.max(1, (line.box.y1 - line.box.y0) * scale);
    const advance = Math.max(1, (line.box.x1 - line.box.x0) * scale) / characters.length;
    for (let start = 0; start < characters.length; start += 100) {
      const part = characters.slice(start, start + 100);
      const glyph = doc.context.register(doc.context.flateStream('1000 0 d0'));
      const differences = part.flatMap((_, i) => [i + 1, PDFName.of('g' + i)]);
      const mapping = part
        .map((char, i) => `<${(i + 1).toString(16).padStart(2, '0')}> <${utf16(char)}>`)
        .join('\n');
      const cmap = `/CIDInit /ProcSet findresource begin
12 dict begin
begincmap
/CIDSystemInfo << /Registry (OpenDesk) /Ordering (Unicode) /Supplement 0 >> def
/CMapName /OpenDeskUnicode def
/CMapType 2 def
1 begincodespacerange
<00> <FF>
endcodespacerange
${part.length} beginbfchar
${mapping}
endbfchar
endcmap
CMapName currentdict /CMap defineresource pop
end
end`;
      const font = doc.context.register(
        doc.context.obj({
          Type: 'Font',
          Subtype: 'Type3',
          FontBBox: [0, 0, 1000, 1000],
          FontMatrix: [0.001, 0, 0, 0.001, 0, 0],
          FirstChar: 1,
          LastChar: part.length,
          Widths: part.map(() => 1000),
          Encoding: { Type: 'Encoding', Differences: differences },
          Resources: {},
          CharProcs: Object.fromEntries(part.map((_, i) => ['g' + i, glyph])),
          ToUnicode: doc.context.register(doc.context.flateStream(cmap)),
        }),
      );
      const key = page.node.newFontDictionary('OCR', font);
      page.pushOperators(
        beginText(),
        setFontAndSize(key, size),
        setTextRenderingMode(TextRenderingMode.Invisible),
        setTextMatrix(
          advance / size,
          0,
          0,
          1,
          line.box.x0 * scale + start * advance,
          page.getHeight() - line.box.y1 * scale,
        ),
        showText(
          PDFHexString.of(part.map((_, i) => (i + 1).toString(16).padStart(2, '0')).join('')),
        ),
        endText(),
      );
    }
  }
}
