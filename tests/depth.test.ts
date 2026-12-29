import { it, expect } from 'vitest';
import { combine, revise } from '../src/features/workbench/draft';
import { blankBook, blankSheet } from '../src/features/sheets/model';
import { calculate } from '../src/features/sheets/formulas';
import { buildPivot } from '../src/features/sheets/pivot';
it('converges after concurrent typing, offline deletion and reordered delivery', () => {
  const first = revise(combine(), 'Team 🌿', 'Arun'),
    base = combine([first]);
  const a = revise(base, 'Our Team 🌿', 'Arun'),
    b = revise(base, 'Team 🌿!', 'Mira');
  const shared = combine([a, b, first]);
  expect(shared.text).toBe('Our Team 🌿!');
  expect(combine([first, b], [a, b])).toEqual(shared);
  const c = revise(shared, 'Our 🌿!', 'Mira'),
    d = revise(shared, 'Our Team of four 🌿!', 'Arun');
  expect(combine(shared.edits, [c, d])).toEqual(combine([d, c], shared.edits));
  expect(combine(shared.edits, [c, d]).text).toContain('four');
  expect(() => combine([{ ...a, after: 'missing' }])).toThrow();
  expect(() => combine([first, { ...first, text: 'substitute' }])).toThrow();
});
it('evaluates nested arrays, worksheet sources, linked spills and aggregate dependencies', () => {
  const b = blankBook(),
    s = b.sheets[0],
    second = blankSheet('May sales');
  b.sheets.push(second);
  second.cells.A1 = { input: '=SEQUENCE(3,2,1)' };
  s.cells = {
    G1: { input: '=SUM(A1#)' },
    D1: { input: '=TAKE(SORT(A1#,2,-1),2)' },
    A1: { input: "=CHOOSECOLS('May sales'!A1#,2,1)" },
    A6: { input: '=HSTACK(TOCOL(A1#),SEQUENCE(6,1))' },
    D6: { input: '=VSTACK(DROP(A1#,1),CHOOSEROWS(A1#,-1))' },
    I1: { input: '=EXPAND(A1#,4,3,"x,y")' },
  };
  expect(calculate(b)[s.id]).toMatchObject({
    A1: 2,
    B3: 5,
    G1: 21,
    D1: 6,
    E2: 3,
    A11: 5,
    B11: 6,
    D8: 6,
    K4: 'x,y',
  });
});
it('rolls lower ranked date groups together while preserving totals', () => {
  const b = blankBook(),
    s = b.sheets[0];
  for (const [i, date] of ['2026-01-22', '2026-01-25', '2026-07-08', '2026-12-01'].entries()) {
    s.cells['A' + (i + 2)] = { input: date };
    s.cells['B' + (i + 2)] = { input: String(i + 1) };
  }
  const out = buildPivot(
    b,
    {
      source: s.id,
      range: 'A1:B5',
      row: 0,
      value: 1,
      metric: 'sum',
      groupBy: 'quarter',
      top: 1,
      order: 'source',
      filtered: false,
      totals: true,
      share: 'value',
    },
    calculate(b),
  );
  expect(out.cells.A2.input).toBe('2026 Q4');
  expect(out.cells.B3.input).toBe('6');
  expect(out.cells.B4.input).toBe('10');
});
import { brief } from '../src/features/workbench/brief';
import { gloss } from '../src/features/workbench/gloss';
import { textOperator } from '../src/features/pdf/textOperator';
import { importValues } from '../src/features/pdf/formData';
import { repair } from '../src/features/ocr/repairTools';
import { runningText } from '../src/features/writer/docxSetup';
import { sequence } from '../src/features/slides/sequenceTools';
import { deck, item, readDeck } from '../src/features/slides/model';
import { pptxExport } from '../src/features/slides/pptxExport';
import { fromPptx } from '../src/features/slides/import';
import { unzipSync } from 'fflate';
import { createTextFile, getFile, putFile, removeFile } from '../src/lib/storage';
import { exportLibrary, restoreLibrary, unpackLibrary } from '../src/lib/backup';
import { getAsset, saveAsset, deleteAsset } from '../src/features/ocr/assets';
import { projectType } from '../src/features/ocr/types';
it('preserves project IDs, stars and source images through a portable backup', async () => {
  const id = await saveAsset(new Blob(['image'], { type: 'image/png' }));
  const blob = new Blob([JSON.stringify({ pages: [{ source: id }] })], { type: projectType });
  const file = {
    ...createTextFile('Scan'),
    type: projectType,
    starred: true,
    size: blob.size,
    blob,
  };
  await putFile(file);
  const archive = await exportLibrary();
  const records = await unpackLibrary(archive);
  expect(await restoreLibrary(records)).toBe(0);
  await removeFile(file.id);
  await deleteAsset(id);
  expect(await restoreLibrary(records)).toBe(2);
  expect((await getFile(file.id))?.starred).toBe(true);
  expect(await (await getAsset(id)).text()).toBe('image');
  await expect(unpackLibrary(new Blob([archive.slice(0, -1), 'X']))).rejects.toThrow();
  await removeFile(file.id);
  await deleteAsset(id);
});
it('combines only supported PDF glyph runs and validates all answers first', () => {
  expect(textOperator('<4 1 4\t2 5> Tj')).toBe('ABP');
  expect(textOperator('<4Z> Tj')).toBeUndefined();
  expect(textOperator('[(New) 0 <20596F726B>] TJ')).toBe('New York');
  expect(textOperator('[(New) 50 (York)] TJ')).toBeUndefined();
  expect(textOperator(String.raw`(Jo \(staff\)) Tj`)).toBe('Jo (staff)');
  const fields = [
    { kind: 'text' as const, name: 'Staff', value: '', options: [], maxLength: 3, readOnly: false },
  ];
  const raw = (value: string) => JSON.stringify({ version: 1, fields: [{ name: 'Staff', value }] });
  expect(importValues(fields, raw('Jo'))[0].value).toBe('Jo');
  expect(() => importValues(fields, raw('Joseph'))).toThrow();
  expect(() => importValues([{ ...fields[0], readOnly: true }], raw('Jo'))).toThrow();
});
it('preserves simple headings and rejects dynamic fields', () => {
  expect(runningText('<root><p><t>Q4</t><t> memo</t></p></root>')).toBe('Q4 memo');
  expect(runningText('<root><p><fldChar/><t>42</t></p></root>')).toBe('');
});
it('joins wrapped OCR lines and fills blank cells without copying headings', () => {
  const rows = [
    ['Team', 'Name'],
    ['A', 'Jo'],
    ['', 'Lee'],
  ];
  expect(repair(rows, 'join', 1)).toBe('Team\tName\nA\tJo Lee');
  expect(repair(rows, 'fill', 0)).toBe('Team\tName\nA\tJo\nA\tLee');
});
it('ranks cited sentences and uses complete terms in three languages', () => {
  expect(brief('We approved a pilot. What could go wrong?')).toContain('[1] We approved a pilot.');
  expect(gloss('Project plan: 42', 0, 1, '').text).toBe('திட்ட வரைவு: 42');
  expect(gloss('கூட்டம்', 1, 2, '').text).toBe('बैठक');
  expect(gloss('Tree treehouse', 0, 1, 'tree | மரம் | पेड़').text).toBe('மரம் treehouse');
});
it('keeps mixed text on PPTX roundtrip and creates a stable animation sequence', async () => {
  const d = deck();
  d.slides[0].items = [
    {
      ...item(),
      text: 'Budget plan',
      runs: [
        { text: 'Budget ', bold: true, color: '#ff0000' },
        { text: 'plan', italic: true, color: '#007700' },
      ],
    },
  ];
  const out = await pptxExport(d);
  const copy = fromPptx(unzipSync(new Uint8Array(out)), 'review.pptx');
  const runs = copy.slides[0].items[0].runs;
  expect(runs?.[0].bold).toBe(true);
  expect(runs?.at(-1)?.italic).toBe(true);
  d.slides[0] = sequence(
    {
      ...d.slides[0],
      items: [
        { ...item(), y: 300 },
        { ...item(), y: 40 },
      ],
    },
    'manual',
  );
  expect(readDeck(JSON.stringify(d)).slides[0].items[1].animation?.order).toBe(0);
});
import { importBook, exportBook } from '../src/features/sheets/io';
import { strFromU8 } from 'fflate';
it('round trips Excel dynamic formula references with cached values and metadata', async () => {
  const book = blankBook(),
    s = book.sheets[0];
  s.cells = {
    A1: { input: '=SEQUENCE(3,2)' },
    D1: { input: '=SORT(A1#,1,-1)' },
    G1: { input: '=SUM(D1#)' },
  };
  const results = calculate(book);
  const [file] = exportBook(book, results, 'xlsx');
  const data = await file.blob.arrayBuffer();
  const zip = unzipSync(new Uint8Array(data));
  const xml = strFromU8(zip['xl/worksheets/sheet1.xml']);
  expect(xml).toContain('_xlfn.SEQUENCE');
  expect(xml).toContain('ref="A1:B3"');
  expect(zip['xl/metadata.xml']).toBeDefined();
  const copy = importBook(data, 'again.xlsx');
  expect(copy.sheets[0].cells.D1.input).toBe('=SORT(A1#,1,-1)');
  expect(calculate(copy)[copy.sheets[0].id]).toMatchObject({ B3: 6, D1: 5, E3: 2, G1: 21 });
});
