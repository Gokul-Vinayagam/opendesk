import { getFile, type FileInfo } from '../../lib/storage';
import { fileSize } from '../../lib/fileFormat';
import { extract, readable } from '../workbench/source';
import { analyze } from '../workbench/analysis';
import { workerRequest } from '../converter/worker';
import { category } from './library';

export type Summary = { file: FileInfo; summary: string; actions: string; notice: string };
export const clip = (s: string, n: number) =>
  Array.from(s).length <= n
    ? s
    : Array.from(s)
        .slice(0, n - 1)
        .join('') + '…';
export async function summarize(file: FileInfo, signal: AbortSignal): Promise<Summary> {
  const base = { file, summary: '', actions: '', notice: '' };
  if (!readable(file)) return { ...base, notice: 'No text reader for this format.' };
  try {
    const text = await extract(file.id, signal);
    signal.throwIfAborted();
    try {
      const result = analyze(text, '', 3);
      return {
        ...base,
        summary: clip((result.results || text).replace(/^\[\d+\] /gm, ''), 1200),
        actions: clip(result.actions, 1500),
      };
    } catch {
      return { ...base, summary: clip(text, 1000), notice: 'Opening excerpt only.' };
    }
  } catch (e) {
    signal.throwIfAborted();
    return { ...base, notice: e instanceof Error ? e.message : 'Could not extract text.' };
  }
}
export type Output = 'Writer brief' | 'Sheets tracker' | 'Slides deck';
export async function createOutput(mode: Output, title: string, rows: Summary[]) {
  if (!rows.length || rows.length > 50 || !title.trim())
    throw Error('Enter a title and choose 1 to 50 sources.');
  const name = clip(title.trim().replace(/[\\/:*?"<>|]/g, '-'), 80);
  if (mode === 'Writer brief') {
    const { paragraph, newWriter } = await import('../writer/model');
    const heading = (text: string, level: number) => ({
      ...paragraph(text),
      type: 'heading',
      attrs: { level },
    });
    const content = [
      heading(name, 1),
      paragraph(rows.length + ' source file' + (rows.length === 1 ? '' : 's')),
    ];
    for (const [i, r] of rows.entries()) {
      content.push(
        heading(i + 1 + '. ' + r.file.name, 2),
        paragraph(category(r.file) + ' · ' + fileSize(r.file.size)),
      );
      for (const line of r.summary.split(/\n+/).filter(Boolean)) content.push(paragraph(line));
      if (r.actions.trim())
        content.push(
          heading('Follow-up', 3),
          ...r.actions.split(/\n+/).filter(Boolean).map(paragraph),
        );
      if (r.notice) content.push(paragraph(r.notice));
    }
    const doc = await newWriter(name, { type: 'doc', content });
    return '/writer/?id=' + doc.id;
  }
  if (mode === 'Sheets tracker') {
    const { blankBook, blankSheet, address, saveBook } = await import('../sheets/model');
    const book = blankBook(name);
    function table(tab: string, columns: string[], widths: number[], data: string[][]) {
      const sheet = blankSheet(tab);
      sheet.freeze = 1;
      sheet.rows = Math.max(sheet.rows, data.length + 1);
      widths.forEach((width, i) => (sheet.widths[i] = width));
      [columns, ...data].forEach((row, i) =>
        row.forEach((value, j) => {
          const input = /^\s*[=+@'-]/u.test(value) ? "'" + value : value;
          sheet.cells[address(i, j)] = {
            input,
            style: i
              ? { wrap: true, background: i % 2 ? '#ffffff' : '#f2f4f6' }
              : { bold: true, background: '#222225', color: '#ffffff' },
          };
        }),
      );
      return sheet;
    }
    const tasks = rows.flatMap((r) =>
      r.actions
        .split(/\n+/)
        .filter((t) => t.trim())
        .map((t) => [t, r.file.name, '', '', 'Open']),
    );
    const tracker = table(
      'Follow-up',
      ['Action', 'Source', 'Owner', 'Due date', 'Status'],
      [380, 220, 160, 130, 150],
      tasks,
    );
    tracker.rules = [
      {
        kind: 'list',
        range: 'E2:E' + tracker.rows,
        values: ['Open', 'In progress', 'Done', 'On hold'],
      },
    ];
    const inventory = table(
      'Sources',
      ['Name', 'Format', 'Size', 'Updated', 'Summary', 'Notes'],
      [240, 150, 105, 190, 410, 270],
      rows.map((r) => [
        r.file.name,
        category(r.file),
        fileSize(r.file.size),
        new Date(r.file.updatedAt).toISOString().slice(0, 10),
        r.summary,
        r.notice,
      ]),
    );
    book.sheets = [inventory, tracker];
    await saveBook(book);
    return '/sheets/?id=' + book.id;
  }
  const { deck, slide, item, saveDeck } = await import('../slides/model');
  const result = deck(name);
  const text = (
    value: string,
    x: number,
    y: number,
    w: number,
    h: number,
    font: number,
    color: string,
    bold = false,
  ) => ({
    ...item(),
    text: value,
    x,
    y,
    width: w,
    height: h,
    fontSize: font,
    color,
    bold,
    transparent: true,
  });
  const accent = '#ff4b40',
    ink = '#19191b';
  result.slides = [
    {
      ...slide(),
      name,
      background: ink,
      items: [
        { ...item('ellipse'), x: 945, y: 55, width: 270, height: 270, fill: accent },
        text(
          'COLLECTION   /   ' + String(rows.length).padStart(2, '0'),
          72,
          72,
          800,
          60,
          24,
          '#cccccc',
          true,
        ),
        text(name, 72, 306, 1110, 344, 60, '#ffffff', true),
      ],
    },
    ...rows.map((r, i) => ({
      ...slide(),
      name: clip(r.file.name, 80),
      background: '#f6f5f2',
      notes: [r.file.name, r.summary, r.actions, r.notice].filter(Boolean).join('\n\n'),
      items: [
        text(category(r.file).toUpperCase(), 64, 55, 840, 48, 24, '#59595e', true),
        text(String(i + 1).padStart(2, '0'), 1090, 50, 135, 65, 38, '#b1231d', true),
        { ...item('rect'), x: 64, y: 123, width: 82, height: 10, fill: accent },
        text(clip(r.file.name, 54), 64, 154, 1140, 150, 44, ink, true),
        text(
          clip((r.summary || r.notice || fileSize(r.file.size)).replace(/\s+/g, ' '), 235),
          64,
          325,
          1130,
          258,
          30,
          ink,
        ),
        text(
          clip((r.actions || name).replace(/\s+/g, ' '), 72),
          64,
          615,
          1120,
          80,
          22,
          '#59595e',
          true,
        ),
      ],
    })),
  ];
  await saveDeck(result);
  return '/slides/?id=' + result.id;
}

export async function archive(files: FileInfo[], signal: AbortSignal) {
  if (files.length > 100 || files.reduce((n, f) => n + f.size, 0) > 30000000)
    throw Error('Select up to 100 files totaling 30 MB.');
  const entries = [];
  let bytes = 0;
  for (const [i, f] of files.entries()) {
    signal.throwIfAborted();
    const src = await getFile(f.id);
    if (!src || src.updatedAt !== f.updatedAt)
      throw Error('A source changed. Refresh before exporting.');
    bytes += src.blob.size;
    if (bytes > 30000000) throw Error('The files exceed 30 MB.');
    const safe = src.name.replace(/[\\/:*?"<>|\p{Cc}]/gu, '_').replace(/[. ]+$/, '');
    entries.push({
      name: String(i + 1).padStart(3, '0') + '-' + (safe || 'file'),
      data: new Uint8Array(await src.blob.arrayBuffer()),
    });
  }
  const data = await workerRequest<Uint8Array<ArrayBuffer>>(
    () =>
      new Worker(new URL('../converter/archive.worker.ts', import.meta.url), { type: 'module' }),
    { mode: 'pack', files: entries },
    signal,
    () => {},
  );
  return new Blob([data], { type: 'application/zip' });
}
