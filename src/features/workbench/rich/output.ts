import { flags } from './marks';
import { lines, passage, writerBody, isHeading, yellow, type Line } from './content';
import type { Draft } from '../draft';
import type { StoredFile } from '../../../lib/storage';
import type { Run } from '../../converter/richText';
export const formats = [
  'Writer',
  'DOCX',
  'PDF',
  'Slides',
  'Sheets',
  'RTF',
  'ODT',
  'HTML',
  'Markdown',
] as const;
export type Format = (typeof formats)[number];
function style(bits: number) {
  return {
    bold: !!(bits & flags.bold),
    italic: !!(bits & flags.italic),
    underline: !!(bits & flags.underline),
    strike: !!(bits & flags.strike),
  };
}
function slideRuns(row: Line): Run[] {
  return row.map(({ bits, text }) => ({
    text,
    ...style(bits),
    ...(bits & flags.highlight ? { highlight: yellow } : {}),
  }));
}
export async function outline(rows: Line[], name: string) {
  const { deck, slide, item, readDeck } = await import('../../slides/model');
  const d = deck(name);
  d.slides = [];
  let title: Line = [],
    body: Run[] = [],
    length = 0,
    lineCount = 0;
  const flush = () => {
    if (!title.length && !body.length) return;
    if (d.slides.length >= 100) throw Error('Choose a shorter outline of at most 100 slides.');
    const heading = title.map((r) => r.text).join('') || 'Slide ' + (d.slides.length + 1);
    const content = body.map((r) => r.text).join('');
    const h = {
      ...item(),
      x: 84,
      y: 60,
      width: 1112,
      height: 150,
      fontSize: heading.length > 60 ? 32 : 48,
      bold: true,
      color: '#143753',
      text: heading,
      ...(title.length ? { runs: slideRuns(title).map((r) => ({ ...r, bold: true })) } : {}),
    };
    d.slides.push({
      ...slide(),
      name: heading.slice(0, 80),
      items: content
        ? [
            h,
            {
              ...item(),
              x: 84,
              y: 225,
              width: 1112,
              height: 425,
              fontSize: content.length > 300 ? 23 : 30,
              color: '#244358',
              text: content,
              runs: body,
            },
          ]
        : [h],
    });
    title = [];
    body = [];
    length = 0;
    lineCount = 0;
  };
  for (const row of rows) {
    if (!row.length) continue;
    if (isHeading(row)) {
      flush();
      title = row;
      continue;
    }
    const n = row.reduce((a, r) => a + r.text.length, 0);
    if (n > 600) throw Error('Split paragraphs longer than 600 characters before creating slides.');
    if (length + n > 600 || lineCount >= 8) flush();
    if (body.length) body.push({ text: '\n' });
    for (const run of slideRuns(row)) body.push(run);
    length += n;
    lineCount++;
  }
  flush();
  return readDeck(JSON.stringify(d));
}
export async function sheet(base: Draft, name: string) {
  const { blankBook, address } = await import('../../sheets/model');
  const { readNative } = await import('../../sheets/validate');
  const b = blankBook(name),
    s = b.sheets[0];
  let row = 0,
    col = 0,
    mask = 63,
    text = '',
    i = 0;
  const flush = () => {
    if (row >= 50000 || col >= 1000 || text.length > 32766) throw Error('Choose a smaller table.');
    s.rows = Math.max(s.rows, row + 1);
    s.cols = Math.max(s.cols, col + 1);
    if (text)
      s.cells[address(row, col)] = {
        input: "'" + text,
        style: {
          ...style(mask),
          ...(mask & flags.heading ? { bold: true } : {}),
          ...(mask & flags.highlight ? { background: yellow } : {}),
        },
      };
    text = '';
    mask = 63;
  };
  for (const c of base.text) {
    const bits = base.styles.get(base.keys[i++]) ?? 0;
    if (c === '\n' || c === '\t') {
      flush();
      if (c === '\n') {
        row++;
        col = 0;
      } else col++;
    } else {
      text += c;
      mask &= bits;
    }
  }
  flush();
  return readNative(JSON.stringify(b));
}
export async function saveSnapshot(
  base: Draft,
  format: Format,
  name: string,
  signal: AbortSignal,
  progress: (s: string) => void,
): Promise<StoredFile> {
  if (!base.text.trim()) throw Error('Add draft text first.');
  const rows = lines(passage(base));
  if (format === 'Slides') {
    const { saveDeck } = await import('../../slides/model');
    const d = await outline(rows, name);
    signal.throwIfAborted();
    return saveDeck(d);
  }
  if (format === 'Sheets') {
    const { saveBook } = await import('../../sheets/model');
    const b = await sheet(base, name);
    signal.throwIfAborted();
    return saveBook(b);
  }
  const body = writerBody(rows);
  if (format === 'Writer') {
    const { saveWriter, defaultSetup } = await import('../../writer/model');
    signal.throwIfAborted();
    return saveWriter({
      id: crypto.randomUUID(),
      version: 1,
      name,
      body,
      setup: { ...defaultSetup },
    });
  }
  const ext = (
    { DOCX: 'docx', PDF: 'pdf', ODT: 'odt', RTF: 'rtf', HTML: 'html', Markdown: 'md' } as const
  )[format];
  if (format === 'PDF') await import('../../writer/writer.css');
  const { documentOutput } = await import('../../converter/documents');
  const blob = await documentOutput(body, ext, name, signal, progress);
  const { importFiles } = await import('../../../lib/storage');
  signal.throwIfAborted();
  return (await importFiles([new File([blob], name + '.' + ext, { type: blob.type })]))[0];
}
