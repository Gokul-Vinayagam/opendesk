import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  decodePDFRawStream,
  StandardFonts,
} from 'pdf-lib';
import type { Replacement } from './studioTypes';

const name = PDFName.of;
function refuse(): never {
  throw Error('Unsupported replacement');
}
function decode(stream: PDFRawStream) {
  if (stream.getContentsSize() > 2_000_000) refuse();
  const data = decodePDFRawStream(stream).decode();
  if (data.length > 4_000_000 || data.some((byte) => byte > 126)) refuse();
  const content = new TextDecoder().decode(data);
  // Accept only a narrow, unambiguous subset. Exclude inline images,
  // comments, escaped strings, arrays, nested resources, and dictionaries.
  if (/[[\]{}%\\]|<<|>>|\b(?:BI|ID|EI|BDC|EMC)\b/.test(content.replace(/^\[\] 0 d$/gm, '')))
    refuse();
  return content;
}
export async function replaceContent(input: ArrayBuffer, change: Replacement) {
  const doc = await PDFDocument.load(input);
  const page = doc.getPage(change.page);
  const res = page.node.Resources()?.clone();
  if (!res) refuse();
  const contents = page.node.Contents();
  const refs = contents instanceof PDFArray ? contents.asArray() : [contents];
  const streams = refs.map((ref) => {
    const value = doc.context.lookup(ref);
    if (!(value instanceof PDFRawStream)) refuse();
    return value;
  });
  const source = streams.map(decode);
  if (change.kind === 'image') {
    const objects = res.lookup(name('XObject'), PDFDict).clone();
    const entries = objects.entries();
    if (entries.length !== 1) refuse();
    const [key, ref] = entries[0];
    const image = doc.context.lookup(ref);
    if (!(image instanceof PDFRawStream)) refuse();
    if (image.dict.get(name('Subtype')) !== name('Image') || image.dict.has(name('ImageMask')))
      refuse();
    if (!/^\/[A-Za-z0-9_-]+$/.test(key.toString())) refuse();
    const uses = source.join('\n').match(/\/[A-Za-z0-9_-]+\s+Do\b/g);
    if (uses?.length !== 1 || uses[0].split(/\s/)[0] !== key.toString()) refuse();
    objects.set(key, (await doc.embedPng(change.image)).ref);
    res.set(name('XObject'), objects);
    page.node.set(name('Resources'), res);
  } else {
    const { find, text } = change;
    if (!find || !text || ![find, text].every((v) => /^[ -~]+$/.test(v))) refuse();
    const fonts = res.lookup(name('Font'), PDFDict);
    const candidates: { index: number; line: number; font: StandardFonts }[] = [];
    source.forEach((stream, index) => {
      let inside = false,
        fontKey = '';
      const lines = stream.split(/\r?\n/);
      for (const [line, raw] of lines.entries()) {
        const op = raw.trim();
        if (op === 'BT') {
          if (inside) refuse();
          inside = true;
          fontKey = '';
          continue;
        }
        if (op === 'ET') {
          if (!inside) refuse();
          inside = false;
          continue;
        }
        const font = op.match(/^\/([\w-]+) [\d.]+ Tf$/);
        if (inside && font) {
          fontKey = font[1];
          continue;
        }
        const match = op.match(/^(?:<((?:[a-fA-F\d]{2})+)>|\(([^()]*)\)) Tj$/);
        if (inside && match) {
          const string =
            match[2] ?? match[1].replace(/../g, (hex) => String.fromCharCode(parseInt(hex, 16)));
          if (string !== find) continue;
          const dict = fonts.lookup(name(fontKey), PDFDict);
          const base = dict.lookup(name('BaseFont'), PDFName).decodeText() as StandardFonts;
          if (
            dict.get(name('Subtype')) !== name('Type1') ||
            dict.get(name('Encoding')) !== name('WinAnsiEncoding') ||
            dict.has(name('FontDescriptor')) ||
            !Object.values(StandardFonts).includes(base)
          )
            refuse();
          candidates.push({ index, line, font: base });
          continue;
        }
        if (/[()<>]|\b(?:BT|ET|Tf|Tj|TJ)\b/.test(op)) refuse();
      }
      if (inside) refuse();
    });
    if (candidates.length !== 1) refuse();
    const { index, line, font } = candidates[0];
    const face = await doc.embedFont(font);
    if (face.widthOfTextAtSize(text, 12) > face.widthOfTextAtSize(find, 12)) refuse();
    const lines = source[index].split(/\r?\n/);
    lines[line] = face.encodeText(text).toString() + ' Tj';
    refs[index] = doc.context.register(doc.context.flateStream(lines.join('\n')));
    page.node.set(name('Contents'), doc.context.obj(refs));
  }
  return (await doc.save({ updateFieldAppearances: false })).slice().buffer as ArrayBuffer;
}
