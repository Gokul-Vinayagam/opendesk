import { it, expect } from 'vitest';
import { read } from 'xlsx';
import { reviewBook } from '../src/features/workbench/auditBook';
import { applyExtension } from '../src/features/workbench/extensions';
import { checkSync } from '../src/features/workbench/checkSync';
import { syncCheck } from '../src/features/workbench/syncCheck';
import { createTextFile, putFile, getFile } from '../src/lib/storage';
import { digest } from '../src/features/workbench/snapshot';
import { correctMatch, uncertain, verifyLine } from '../src/features/ocr/reviewLines';
import { defaults, correctPage, type OcrProject } from '../src/features/ocr/types';
import { native } from '../src/features/workbench/review/native';
import { blankBook } from '../src/features/sheets/model';
import { readNative } from '../src/features/sheets/validate';
import { deck, readDeck } from '../src/features/slides/model';
import { combineLive } from '../src/features/projects/liveMerge';
import { readWriter, defaultSetup, paragraph } from '../src/features/writer/model';
it('writes all source rows and check settings, preserving formula-like strings and identifiers', () => {
  const raw = reviewBook({
    names: ['ID', 'Note'],
    rows: [
      ['ID', 'Note'],
      ['001', '=1+2'],
      ['A', 'one'],
      ['A', 'two'],
      ['C', ''],
    ],
    column: 0,
    offset: 8,
    header: 1,
    rules: [{ kind: 'required', column: 1, value: '' }],
  });
  const b = read(raw, { type: 'array' });
  expect(b.SheetNames).toEqual(['Review', 'Passing', 'Excluded', 'Checks']);
  expect(b.Sheets.Passing.B2).toMatchObject({ t: 's', v: '=1+2' });
  expect(b.Sheets.Passing.B2.f).toBeUndefined();
  expect(b.Sheets.Passing.A2.v).toBe('001');
  expect(b.Sheets.Excluded.B2.v).toBe('one');
  expect(b.Sheets.Review.C3.v).toMatch(/First occurrence/);
  expect(b.Sheets.Review.A2.v).toBe(10);
  expect(b.Sheets.Checks.C3.v).toBe('Required value');
});
it('exports only the held group from a local automation recipe', () => {
  const input = 'Key\tValue\nA\t1\nB\t2\nC\t\nA\t3';
  expect(
    applyExtension(input, {
      name: 'Test',
      version: 1,
      steps: ['keep excluded TSV rows (with header)'],
    }),
  ).toBe('Key\tValue\nA\t1\nC\t\nA\t3');
});
const checks = new File(
  [
    JSON.stringify({
      version: 2,
      columns: ['ID', 'Date'],
      key: 0,
      named: true,
      checks: [{ column: 1, kind: 'date', value: '' }],
    }),
  ],
  'data.json',
);
it('accepts reordered named CSV columns but blocks key conflicts and missing headings', async () => {
  const run = (v: string) => checkSync(new Blob([v]), 'a.csv', 'b.CSV', checks);
  await expect(run('Date,ID\n2024-02-29,"a,b"')).resolves.toBeUndefined();
  await expect(run('Date,ID\n2024-02-29,x\n2025-02-28,x')).rejects.toThrow(/conflicts/);
  await expect(run('Date,Code\n2024-02-29,x')).rejects.toThrow(/headings/);
});
it('blocks invalid TSV records before the first write in both sync directions', async () => {
  const f = createTextFile('events.tsv');
  const value = 'ID\tDate\nA\t2024-02-29',
    bad = value.replace('2024', '2025');
  const update = async (text: string) =>
    putFile({ ...f, blob: new Blob([text]), size: text.length, revision: crypto.randomUUID() });
  await update(value);
  let file = new File([bad], f.name);
  let writes = 0;
  const handle = {
    name: f.name,
    getFile: async () => file,
    createWritable: () => {
      writes++;
      throw Error();
    },
  } as unknown as FileSystemFileHandle;
  const binding = { id: f.id, base: await digest(new Blob([value])), handle };
  const tick = (key = '') => syncCheck(binding, key, new AbortController().signal, checks);
  await expect(tick((await tick()).pending)).rejects.toThrow(/flagged/);
  expect(await (await getFile(f.id))!.blob.text()).toBe(value);
  file = new File([value], f.name);
  await update(bad);
  await expect(tick((await tick()).pending)).rejects.toThrow(/flagged/);
  expect(writes).toBe(0);
});
it('preserves human verified lines across bulk corrections and clears verification on edit', () => {
  const line = {
    text: 'T0',
    original: 'T0',
    confidence: 33,
    box: { x0: 0, y0: 0, x1: 120, y1: 40 },
    words: [],
    block: 0,
    paragraph: 0,
  };
  const doc: OcrProject = {
    version: 1,
    id: 'scan',
    name: 'test',
    languages: ['eng'],
    pages: [
      {
        id: '1',
        source: 'file',
        selected: true,
        name: 'Page',
        number: 1,
        settings: defaults,
        lines: [line, { ...line }],
      },
    ],
  };
  const next = verifyLine(doc, uncertain(doc, 70)[0], true);
  expect(uncertain(next, 70).map((v) => v.line)).toEqual([1]);
  expect(uncertain(next, 70, true)).toHaveLength(1);
  const out = correctMatch(next, uncertain(next, 70)[0], 'TO', true);
  expect(out.pages[0].lines?.map((l) => l.text)).toEqual(['T0', 'TO']);
  expect(correctPage(out.pages[0], 'TX\nTO').lines?.[0].verified).toBeUndefined();
  expect(uncertain(verifyLine(next, uncertain(next, 70, true)[0], false), 70)).toHaveLength(2);
});
const input = (a: unknown, b: unknown, ext: string) => ({
  name: 'Merged',
  id: 'copy',
  left: new Blob([JSON.stringify(a)]),
  right: new Blob([JSON.stringify(b)]),
  ext,
});
it('reviews sheet settings independently from cells and slide size independently from handouts', async () => {
  const a = blankBook(),
    b = structuredClone(a);
  b.sheets[0].widths.A = 175;
  b.sheets[0].landscape = !a.sheets[0].landscape;
  b.sheets[0].cells.A1 = { input: 'No' };
  const out = await native({ ...input(a, b, 'opensheet'), chosen: [0] });
  expect(readNative(await out.blob!.text()).sheets[0]).toEqual({
    ...a.sheets[0],
    widths: { A: 175 },
  });
  const d = deck(),
    e = {
      ...d,
      widthInches: 8,
      heightInches: 8,
      printStyle: { title: 'A', footer: 'B', count: 2, notes: true },
    };
  const changes = await native({ ...input(d, e, 'openslides'), chosen: [0] });
  expect(readDeck(await changes.blob!.text())).toMatchObject({ widthInches: 8, heightInches: 8 });
  expect(readDeck(await changes.blob!.text()).printStyle).toBeUndefined();
});
it('merges independent header, footer, speaker notes and design edits', () => {
  const a = {
    version: 1 as const,
    id: 'local',
    name: 'Doc',
    body: { type: 'doc', content: [paragraph('A')] },
    setup: defaultSetup,
  };
  expect(
    combineLive(
      a,
      { ...a, setup: { ...a.setup, header: 'Head' } },
      { ...a, setup: { ...a.setup, footer: 'Foot' } },
      readWriter,
    )?.setup,
  ).toMatchObject({ header: 'Head', footer: 'Foot' });
  const d = deck(),
    left = structuredClone(d),
    right = structuredClone(d);
  left.slides[0].notes = 'Notes';
  right.slides[0].background = '#abcd00';
  expect(combineLive(d, left, right, readDeck)?.slides[0]).toMatchObject({
    notes: 'Notes',
    background: '#abcd00',
  });
});
