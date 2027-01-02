import { PDFName, PDFArray, PDFNumber, PDFDict, PDFRawStream, decodePDFRawStream } from 'pdf-lib';

const key = PDFName.of;
function reject(): never {
  throw Error('Unsupported Identity-H text.');
}

// Only accept a single two-byte code space and explicit one-to-one mappings.
// Never guess from glyph IDs, system fonts or the subset font name.
export function readCMap(source: string) {
  if (source.length > 1000000 || /[^\t\n\f\r -~]/.test(source)) reject();
  const text = source
    .replace(/%[^\r\n]*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (/usecmap|begincid|beginnotdef|\/WMode\s+(?!0\b)/i.test(text)) reject();
  const space = /\b1 begincodespacerange\s*<0000>\s*<[Ff]{4}>\s*endcodespacerange\b/.exec(text);
  if (
    !space ||
    !text.slice(0, space.index).endsWith(' ') ||
    !/\bbegincmap\b/.test(text.slice(0, space.index)) ||
    /beginbf|begincodespace|endcmap/.test(text.slice(0, space.index))
  )
    reject();
  const end = text.indexOf('endcmap');
  if (end < space.index || /beginbf|begincmap|begincodespace/.test(text.slice(end))) reject();
  const section = text.slice(space.index + space[0].length, end).trim();
  const block = /(\d{1,5}) beginbf(char|range)\s*/y;
  const hex = /<([\da-fA-F]{4})>\s*/y;
  let pos = 0;
  function number() {
    hex.lastIndex = pos;
    const hit = hex.exec(section);
    if (!hit) reject();
    pos = hex.lastIndex;
    return parseInt(hit[1], 16);
  }
  const chars = new Map<number, string>();
  while (pos < section.length) {
    block.lastIndex = pos;
    const found = block.exec(section);
    if (!found) reject();
    pos = block.lastIndex;
    for (let i = 0; i < Number(found[1]); i++) {
      const start = number(),
        last = found[2] === 'range' ? number() : start,
        value = number();
      if (
        last < start ||
        value + last - start > 65535 ||
        (last > start && (value & 255) + last - start > 255)
      )
        reject();
      for (let code = start; code <= last; code++) {
        if (chars.has(code) || chars.size >= 32768) reject();
        chars.set(code, String.fromCharCode(value + code - start));
      }
    }
    const close = 'endbf' + found[2];
    if (!section.startsWith(close, pos)) reject();
    pos += close.length;
    if (section[pos] === ' ') pos++;
  }
  if (!chars.size) reject();
  return chars;
}

function advances(font: PDFDict) {
  const widths = font.lookupMaybe(key('W'), PDFArray);
  const fallback = font.lookupMaybe(key('DW'), PDFNumber)?.asNumber() ?? 1000;
  const sizes = new Map<number, number>();
  if (widths)
    for (let i = 0; i < widths.size();) {
      const first = widths.lookup(i++, PDFNumber).asNumber();
      const kind = widths.lookup(i++);
      if (!Number.isInteger(first) || first < 0) reject();
      const end =
        kind instanceof PDFArray
          ? first + kind.size() - 1
          : kind instanceof PDFNumber
            ? kind.asNumber()
            : reject();
      if (!Number.isInteger(end) || end < first || end > 65535) reject();
      const fixed =
        kind instanceof PDFNumber ? widths.lookup(i++, PDFNumber).asNumber() : undefined;
      for (let id = first; id <= end; id++) {
        if (sizes.has(id)) reject();
        sizes.set(
          id,
          kind instanceof PDFArray ? kind.lookup(id - first, PDFNumber).asNumber() : fixed!,
        );
      }
    }
  return (code: number) => {
    const width = sizes.get(code) ?? fallback;
    if (!(width > 0 && width <= 10000)) reject();
    return width;
  };
}
export function identityFont(dict: PDFDict) {
  if (dict.get(key('Encoding')) !== key('Identity-H')) reject();
  const fonts = dict.lookup(key('DescendantFonts'), PDFArray);
  const cid = fonts.lookup(0, PDFDict),
    gid = cid.get(key('CIDToGIDMap'));
  if (
    fonts.size() !== 1 ||
    cid.get(key('Subtype')) !== key('CIDFontType2') ||
    (gid && gid !== key('Identity'))
  )
    reject();
  const data = cid.lookup(key('FontDescriptor'), PDFDict).lookup(key('FontFile2'));
  const map = dict.lookup(key('ToUnicode'));
  if (!(data instanceof PDFRawStream) || !(map instanceof PDFRawStream)) reject();
  if (!data.getContentsSize() || map.getContentsSize() > 1000000 || map.dict.has(key('UseCMap')))
    reject();
  const chars = readCMap(new TextDecoder('ascii').decode(decodePDFRawStream(map).decode()));
  const width = advances(cid);
  return (bytes: number[]) => {
    const original = new Map<string, number>();
    let text = '';
    for (let i = 0; i < bytes.length; i += 2) {
      const code = bytes[i] * 256 + bytes[i + 1],
        char = chars.get(code);
      if (!code || !char || (original.has(char) && original.get(char) !== code)) reject();
      original.set(char, code);
      text += char;
    }
    const codes = (s: string) => Array.from(s, (c) => original.get(c) ?? reject());
    return {
      text,
      face: {
        width: (s: string) => codes(s).reduce((total, n) => total + width(n), 0),
        encode: (s: string) =>
          '<' +
          codes(s)
            .map((n) => n.toString(16).padStart(4, '0'))
            .join('') +
          '>',
      },
    };
  };
}
