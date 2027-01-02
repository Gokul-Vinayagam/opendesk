import { selectOccurrence, type Selection } from './selectOccurrence';
import { contentLines } from './contentLines';
import { fitText } from './fitText';
import { replacementFont, type Faces } from './replacementFont';
import { drawTransform, draws } from './draws';
import { encodeRun, moveSpacing, textOperator, type Adjustment } from './textOperator';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import type { Replacement } from './studioTypes';
const name = PDFName.of;
function refuse(): never {
  throw Error('Unsupported replacement');
}
function decode(stream: PDFRawStream) {
  if (stream.getContentsSize() > 2_000_000) refuse();
  const data = decodePDFRawStream(stream).decode();
  if (data.length > 4_000_000 || data.some((byte) => byte > 126)) refuse();
  return contentLines(new TextDecoder().decode(data));
}
export class ReplacementError extends Error {}
type TextChange = Extract<Replacement, { kind: 'text' }>;
async function editPage(doc: PDFDocument, change: Replacement, faces: Faces, selection: Selection) {
  const page = doc.getPage(change.page);
  if (!page.node.Contents() && change.kind === 'text') return 0;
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
  if (change.kind !== 'text') {
    const objects = res.lookup(name('XObject'), PDFDict).clone();
    const entries = objects.entries();
    const uses = draws(source);
    if (!change.ordinal && (entries.length !== 1 || uses.length !== 1)) refuse();
    const draw = uses[(change.ordinal ?? 1) - 1];
    if (!draw) refuse();
    const selected = draw.key;
    const target = entries.find(([k]) => k.toString() === selected);
    if (!target) refuse();
    const [key, ref] = target;
    const image = doc.context.lookup(ref);
    if (!(image instanceof PDFRawStream)) refuse();
    if (image.dict.get(name('Subtype')) !== name('Image') || image.dict.has(name('ImageMask')))
      refuse();
    if (!/^\/[A-Za-z0-9_-]+$/.test(key.toString())) refuse();
    if (change.kind === 'transform') {
      if (!draw.isolated) refuse();
      refs[draw.index] = doc.context.register(
        doc.context.flateStream(drawTransform(source[draw.index], draw.line, change)),
      );
      page.node.set(name('Contents'), doc.context.obj(refs));
      return 1;
    }
    const replacement = await doc.embedPng(change.image);
    if (change.allUses || uses.filter((x) => x.key === selected).length === 1)
      objects.set(key, replacement.ref);
    else {
      if (!draw.isolated) refuse();
      const unique = objects.uniqueKey('OpenDesk');
      objects.set(unique, replacement.ref);
      const lines = source[draw.index].split(/\r?\n/);
      lines[draw.line] = unique.toString() + ' Do';
      refs[draw.index] = doc.context.register(doc.context.flateStream(lines.join('\n')));
      page.node.set(name('Contents'), doc.context.obj(refs));
    }
    res.set(name('XObject'), objects);
    page.node.set(name('Resources'), res);
  } else {
    const { find, text } = change;
    if (!find || !text || ![find, text].every((v) => /^[\x20-\x7e\xa1-\xff€–—‘’“”•…]+$/.test(v)))
      refuse();
    const fonts = res.lookupMaybe(name('Font'), PDFDict);
    const candidates: {
      index: number;
      line: number;
      font: PDFDict;
      offsets: Adjustment[];
      before: string;
      after: string;
      at?: number;
    }[] = [];
    source.forEach((stream, index) => {
      let inside = false,
        fontKey = '';
      const lines = stream.split(/\r?\n/);
      for (const [line, raw] of lines.entries()) {
        const op = raw.trim();
        if (op.endsWith(' BDC')) continue; // contentLines admits only a balanced MCID tag.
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
        const font = op.match(/^\/([\w-]+)\s+[\d.]+\s+Tf$/);
        if (inside && font) {
          fontKey = font[1];
          continue;
        }
        if (inside && /(?:^| )(?:q|Q|gs)$/.test(op)) refuse();
        const offsets: Adjustment[] = [];
        const string = inside ? textOperator(op, offsets) : undefined;
        if (string !== undefined) {
          if (change.partial ? !string.includes(find) : string !== find) continue;
          if (
            !/^[\x20-\x7e\xa1-\xff€–—‘’“”•…]+$/.test(string) ||
            string.length > 32767 ||
            text.length > 32767 ||
            candidates.length >= 1000
          )
            refuse();
          const hit = selectOccurrence(string, change, selection);
          if (!hit) continue;
          if (!fonts) refuse();
          const dict = fonts.lookup(name(fontKey), PDFDict);
          candidates.push({
            index,
            line,
            font: dict,
            offsets,
            before: string,
            ...hit,
          });
          continue;
        }
        if (/[()<>]|\b(?:BT|ET|Tf|Tj|TJ)\b/.test(op)) refuse();
      }
      if (inside) refuse();
    });
    if (!candidates.length) return 0;
    if (!change.all && candidates.length > 1)
      throw new ReplacementError('More than one match. Narrow the search or select Replace all.');
    const edits = new Map<number, string[]>();
    for (const { index, line, font, before, after, offsets, at } of candidates) {
      const face = await replacementFont(doc, font, faces, before);
      const shifted = moveSpacing(offsets, before, find, text, at);
      if (!shifted)
        throw new ReplacementError(
          'Text with custom spacing on page ' +
            (change.page + 1) +
            ' requires matching word boundaries or the same number of characters.',
        );
      const lines = edits.get(index) ?? source[index].split(/\r?\n/);
      const advance = lines[line].trim().endsWith("'");
      lines[line] = encodeRun(after, shifted, face.encode);
      const fitted = fitText(
        lines[line],
        change.fit,
        face.width(before),
        face.width(after),
        !!offsets.length,
        source,
      );
      if (!fitted)
        throw new ReplacementError(
          'The new text is too wide for page ' + (change.page + 1) + '. Choose shorter text.',
        );
      lines[line] = advance ? 'T*\n' + fitted : fitted;
      edits.set(index, lines);
    }
    for (const [index, lines] of edits)
      refs[index] = doc.context.register(doc.context.flateStream(lines.join('\n')));
    page.node.set(name('Contents'), doc.context.obj(refs));
    return change.occurrence
      ? 1
      : candidates.reduce((n, c) => n + c.before.split(find).length - 1, 0);
  }
  return 1;
}
export async function applyReplacement(doc: PDFDocument, change: Replacement) {
  const pages =
    change.kind === 'text' && change.pages ? Array.from(new Set(change.pages)) : [change.page];
  if (
    !pages.length ||
    pages.length > 200 ||
    pages.some((i) => !Number.isInteger(i) || i < 0 || i >= doc.getPageCount())
  )
    throw new ReplacementError('Select 1–200 pages in this PDF.');
  const faces: Faces = new Map(),
    hits: string[] = [];
  const selection: Selection = { seen: 0, description: '' };
  if (
    change.kind === 'text' &&
    change.occurrence !== undefined &&
    (change.all || !Number.isSafeInteger(change.occurrence) || change.occurrence < 1)
  )
    throw new ReplacementError('Choose a positive match number or replace all.');
  let total = 0;
  for (const page of pages) {
    let count;
    try {
      count = await editPage(doc, { ...change, page }, faces, selection);
    } catch (e) {
      if (e instanceof ReplacementError) throw e;
      throw new ReplacementError(
        'Cannot safely edit page ' +
          (page + 1) +
          '. Check its font, content and match options. No copy was saved.',
      );
    }
    if (count) {
      total += count;
      hits.push(page + 1 + ' (' + count + ')');
    }
    if (change.kind === 'text' && !change.all && total > 1)
      throw new ReplacementError('Multiple matches. Narrow the search or select Replace all.');
  }
  if (change.kind === 'text' && change.occurrence && !total)
    throw new ReplacementError(
      'Match ' +
        change.occurrence +
        ' was not found. Found ' +
        selection.seen +
        ' in the selected pages.',
    );
  if (!total)
    throw new ReplacementError(
      'No matching editable content. Check capitalization, page range and text options.',
    );
  const matches = total + ' match' + (total === 1 ? '' : 'es');
  return (
    matches +
    ' across ' +
    hits.length +
    ' of ' +
    pages.length +
    ' selected pages. Page (matches) · ' +
    hits.join(', ') +
    (selection.description ? ' · ' + selection.description + ' of ' + selection.seen : '')
  );
}
export async function reviewReplacement(input: ArrayBuffer, change: TextChange) {
  return applyReplacement(await PDFDocument.load(input), change);
}
export async function replaceContent(input: ArrayBuffer, change: Replacement) {
  const doc = await PDFDocument.load(input);
  await applyReplacement(doc, change);
  return (await doc.save({ updateFieldAppearances: false })).slice().buffer as ArrayBuffer;
}
