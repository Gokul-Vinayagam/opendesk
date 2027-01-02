import { pageChoices, slideChoices, slideSetup, sheetSetup } from './details';
import { scanLines } from './scanLines';
import { tableCells } from './tableCells';
import type { WriterNode } from '../../writer/model';
import { lineChanges } from '../lineChanges';
import { Review, type Job } from './plan';
import type { OcrProject } from '../../ocr/types';

function styles(node: WriterNode) {
  const names = new Set<string>();
  function walk(n: WriterNode) {
    for (const m of n.marks ?? []) {
      names.add(m.type);
      if (m.type === 'link' && typeof m.attrs?.href === 'string') names.add(m.attrs.href);
    }
    n.content?.forEach(walk);
  }
  walk(node);
  return [...names].join(', ');
}
function blocks<T>(
  r: Review,
  a: T[],
  b: T[],
  kind: string,
  describe: (v: T) => string,
  detail?: (x: T, y: T, label: string) => T | undefined,
) {
  const key = (v: T) => JSON.stringify(v);
  const changes = lineChanges(a.map(key), b.map(key));
  const out: T[] = [];
  let pos = 0;
  for (const c of changes) {
    for (; pos < c.left; pos++) out.push(a[pos]);
    const left = a.slice(c.left, c.left + c.before.length),
      right = b.slice(c.right, c.right + c.after.length);
    const replace = (x: T[], y: T[], offset: number) => {
      const label =
        kind +
        ' ' +
        (c.left + offset + 1) +
        (x.length !== 1 || y.length !== 1 ? ' · ' + x.length + ' → ' + y.length : '');
      if (detail && x.length === 1 && y.length === 1) {
        const merged = detail(x[0], y[0], label);
        if (merged) {
          out.push(merged);
          return;
        }
      }
      const before = x.map(describe).join('\n'),
        after = y.map(describe).join('\n');
      const use = r.add(label, before, after, before === after ? ['format or object'] : []);
      for (const v of use ? y : x) out.push(v);
    };
    if (left.length === right.length) left.forEach((v, i) => replace([v], [right[i]], i));
    else replace(left, right, 0);
    pos += left.length;
  }
  return out.concat(a.slice(pos));
}
function ocr(raw: string) {
  const doc = JSON.parse(raw) as OcrProject;
  if (doc.version !== 1 || !Array.isArray(doc.pages) || !Array.isArray(doc.languages))
    throw Error('Invalid OCR project.');
  return doc;
}
export async function native(job: Job) {
  const r = new Review(job);
  const [left, right] = await Promise.all(
    [job.left, job.right].map(async (b) =>
      new TextDecoder('utf-8', { fatal: true }).decode(await b.arrayBuffer()),
    ),
  );
  if (job.ext === 'opendoc') {
    const { readWriter, plainText, paragraph } = await import('../../writer/model');
    const a = readWriter(left),
      b = readWriter(right);
    a.setup = pageChoices(r, a.setup, b.setup);
    const describe = (node: WriterNode) =>
      [node.type, styles(node), plainText(node)].filter(Boolean).join(' · ');
    a.body.content = blocks(
      r,
      a.body.content ?? [],
      b.body.content ?? [],
      'Block',
      describe,
      (x, y, label) => tableCells(r, x, y, label, describe),
    );
    if (!a.body.content.length) a.body.content = [paragraph()];
    return r.json(
      a,
      readWriter,
      'Each block includes its formatting, embedded images and comments. Tables with matching layouts offer a choice for each changed cell. Check row order. Simple rectangular tables can review inserted or deleted rows. Changed columns or merged grids use whole tables. Workspace attachments stay in place.',
    );
  }
  if (job.ext === 'openslides') {
    const { readDeck } = await import('../../slides/model');
    const a = readDeck(left),
      b = readDeck(right);
    const describe = (items: typeof a.master) =>
      items
        ?.map((o) =>
          [
            o.kind,
            o.text,
            o.link,
            o.jump,
            o.x + ',' + o.y,
            o.width + '×' + o.height,
            ...(o.rows ?? []).map((row) => row.join(' | ')),
          ]
            .filter(Boolean)
            .join(' · '),
        )
        .join('\n') ?? '';
    if (
      JSON.stringify(a.master) !== JSON.stringify(b.master) &&
      r.add('Master objects', describe(a.master), describe(b.master), ['design'])
    )
      a.master = b.master;
    slideSetup(r, a, b);
    a.slides = blocks(
      r,
      a.slides,
      b.slides,
      'Slide',
      (s) => [s.name, s.background, s.transition, describe(s.items), s.notes].join('\n'),
      (x, y, label) => slideChoices(r, x, y, label, describe),
    );
    const ids = new Set(a.slides.map((s) => s.id));
    if (
      job.chosen &&
      (!a.slides.length ||
        ids.size !== a.slides.length ||
        a.shows?.some((s) => s.ids.some((id) => !ids.has(id))))
    )
      throw Error(
        'Keep at least one slide. Select moved slides together and keep slides used by a custom show.',
      );
    return r.json(
      a,
      readDeck,
      'Choose layer order, objects, comments, notes and design separately on matching slides. Structural changes use whole slides. Slide size and handout settings can be reviewed separately. Workspace custom shows are retained.',
    );
  }
  if (job.ext === 'ocr') {
    const a = ocr(left),
      b = ocr(right);
    if (a.id !== b.id) throw Error('Use versions of the same OCR project.');
    const pages = new Map(b.pages.map((p) => [p.id, p]));
    for (const page of a.pages) {
      const other = pages.get(page.id);
      if (
        !other ||
        page.source !== other.source ||
        !page.lines ||
        !other.lines ||
        page.width !== other.width ||
        page.height !== other.height ||
        page.angle !== other.angle
      )
        continue;
      scanLines(r, page.number, page.lines, other.lines);
    }
    return r.json(
      a,
      ocr,
      'Only corrections on matching scan lines are compared. Original scans, words and coordinates stay in place.',
    );
  }
  const { readNative } = await import('../../sheets/validate');
  const { rangeOf } = await import('../../sheets/model');
  const a = readNative(left),
    b = readNative(right);
  const incoming = new Map(b.sheets.map((s) => [s.name, s]));
  for (const sheet of a.sheets) {
    const other = incoming.get(sheet.name);
    if (
      !other ||
      sheet.protected ||
      sheet.pivot ||
      other.pivot ||
      JSON.stringify(sheet.merges) !== JSON.stringify(other.merges)
    )
      continue;
    sheetSetup(r, sheet, other);
    for (const key of new Set([...Object.keys(sheet.cells), ...Object.keys(other.cells)])) {
      const x = sheet.cells[key],
        y = other.cells[key];
      if (JSON.stringify(x) === JSON.stringify(y)) continue;
      const { r: row, c: col } = rangeOf(key).s;
      const flags: string[] = [];
      if (y?.input.startsWith('=')) flags.push('formula');
      if (x?.input === y?.input) flags.push('style or comment');
      if (
        !r.add(
          sheet.name + '!' + key,
          x ? JSON.stringify(x) : '',
          y ? JSON.stringify(y) : '',
          flags,
        )
      )
        continue;
      if (y) {
        sheet.rows = Math.max(sheet.rows, row + 1);
        sheet.cols = Math.max(sheet.cols, col + 1);
        sheet.cells[key] = y;
      } else delete sheet.cells[key];
    }
  }
  if (job.chosen && a.sheets.some((s) => s.pivot)) {
    const { calculate } = await import('../../sheets/formulas');
    const { buildPivot } = await import('../../sheets/pivot');
    const results = calculate(a);
    for (const [i, s] of a.sheets.entries())
      if (s.pivot) a.sheets[i] = buildPivot(a, s.pivot, results, s.id);
  }
  return r.json(
    a,
    readNative,
    'Review cell values, formulas, styles and comments. Equal-sized grids can also compare widths, frozen panes, validation, conditional formatting and print settings. Only editable sheets with matching names and merges qualify. Linked pivot summaries refresh on save.',
  );
}
