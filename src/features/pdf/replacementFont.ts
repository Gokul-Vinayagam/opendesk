import {
  PDFName,
  PDFDict,
  PDFNumber,
  PDFArray,
  PDFRawStream,
  StandardFonts,
  type PDFDocument,
} from 'pdf-lib';
const key = PDFName.of;
export type Faces = Map<StandardFonts, Awaited<ReturnType<PDFDocument['embedFont']>>>;
function unsupported(): never {
  throw Error('Unsupported font');
}
// An embedded subset may lack an otherwise valid WinAnsi character.
// Reuse only byte codes demonstrated in this run, with explicit advances.
const byteCodes = new Map(
  Array.from(
    new TextDecoder('windows-1252').decode(Uint8Array.from({ length: 256 }, (_, i) => i)),
    (char, byte) => [char, byte] as const,
  ),
);
function winAnsi(char: string) {
  const code = byteCodes.get(char);
  if (
    code === undefined ||
    code < 32 ||
    code === 127 ||
    (char.charCodeAt(0) >= 128 && char.charCodeAt(0) < 160)
  )
    return unsupported();
  return code;
}
export function embeddedWidth(dict: PDFDict, original: string, next: string) {
  const subtype = dict.get(key('Subtype'));
  if (
    (subtype !== key('TrueType') && subtype !== key('Type1')) ||
    dict.get(key('Encoding')) !== key('WinAnsiEncoding') ||
    dict.has(key('ToUnicode'))
  )
    return unsupported();
  const descriptor = dict.lookup(key('FontDescriptor'), PDFDict);
  const font = descriptor.lookup(key(subtype === key('TrueType') ? 'FontFile2' : 'FontFile'));
  const flags = descriptor.lookup(key('Flags'), PDFNumber).asNumber();
  if (!(font instanceof PDFRawStream) || !font.getContentsSize() || !(flags & 32) || flags & 4)
    return unsupported();
  const start = dict.lookup(key('FirstChar'), PDFNumber).asNumber(),
    end = dict.lookup(key('LastChar'), PDFNumber).asNumber(),
    widths = dict.lookup(key('Widths'), PDFArray);
  if (!Number.isInteger(start) || start < 0 || end > 255 || end - start + 1 !== widths.size())
    return unsupported();
  const allowed = new Set(original);
  let total = 0;
  for (const char of next) {
    const code = winAnsi(char);
    if (!allowed.has(char) || code < start || code > end) return unsupported();
    const width = widths.lookup(code - start, PDFNumber).asNumber();
    if (!(width > 0 && width <= 10000)) return unsupported();
    total += width;
  }
  return total;
}
export async function replacementFont(
  doc: PDFDocument,
  dict: PDFDict,
  faces: Faces,
  before: string,
) {
  const encoding = dict.get(key('Encoding'));
  const standard = !encoding || encoding === key('StandardEncoding');
  if (!standard && encoding !== key('WinAnsiEncoding')) return unsupported();
  if (dict.has(key('FontDescriptor'))) {
    return {
      width: (text: string) => embeddedWidth(dict, before, text),
      encode: (text: string) =>
        '<' + Array.from(text, (c) => winAnsi(c).toString(16).padStart(2, '0')).join('') + '>',
    };
  }
  const font = dict.lookup(key('BaseFont'), PDFName).decodeText() as StandardFonts;
  if (dict.get(key('Subtype')) !== key('Type1') || !Object.values(StandardFonts).includes(font))
    return unsupported();
  if (
    font === StandardFonts.Symbol ||
    font === StandardFonts.ZapfDingbats ||
    dict.has(key('ToUnicode'))
  )
    return unsupported();
  // StandardEncoding and WinAnsi have the same printable ASCII bytes except
  // the single quote and grave accent, which map to different glyphs.
  function compatible(text: string) {
    if (standard && /[^\x20-\x26\x28-\x5f\x61-\x7e]/.test(text)) return unsupported();
    return text;
  }
  compatible(before);
  const face = faces.get(font) ?? (await doc.embedFont(font));
  faces.set(font, face);
  return {
    width: (text: string) => face.widthOfTextAtSize(compatible(text), 12),
    encode: (text: string) => face.encodeText(compatible(text)).toString(),
  };
}
