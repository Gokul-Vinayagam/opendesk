import { lookupExample } from '../src/features/sheets/desk/lookupExample';
import { it, expect } from 'vitest';
import { combine, revise } from '../src/features/workbench/draft';
import { inverseEdit } from '../src/features/workbench/undoDraft';
import { blankBook } from '../src/features/sheets/model';
import { calculate } from '../src/features/sheets/formulas';
import { exportBook, importBook } from '../src/features/sheets/io';
import { setCells } from '../src/features/sheets/operations';
import { contentLines } from '../src/features/pdf/contentLines';
import { replaceContent, reviewReplacement } from '../src/features/pdf/replaceContent';
import { PDFDocument, PDFName, PDFRawStream, StandardFonts, decodePDFRawStream } from 'pdf-lib';
import { textOperator } from '../src/features/pdf/textOperator';
function draft(...versions: string[]) {
  return versions.reduce(
    (d, value, i) => combine(d.edits, [revise(d, value, String(i))]),
    combine(),
  );
}
it('undoes one change by character identity and retains other edits, even with repeated words', () => {
  const now = draft('red 🟦 red', 'red 📎 red', 'red 📎 red again');
  const { undo, result } = inverseEdit(now, 1, 'Kim');
  expect(result).toBe('red 🟦 red again');
  expect(combine([undo], now.edits, [undo]).text).toBe(result);
  expect(now.text).toBe('red 📎 red again');
  expect(inverseEdit(draft('aa', 'aaa', 'baaa'), 1, 'K').result).toBe('baa');
});
it('restores deletions once and refuses overlapping changes and duplicate removals', () => {
  const current = draft('cat sat', 'cat at');
  const first = inverseEdit(current, 1, 'K');
  expect(first.result).toBe('cat sat');
  expect(() => inverseEdit(combine(current.edits, [first.undo]), 1, 'K')).toThrow(/overlaps/);
  expect(() => inverseEdit(draft('abc', 'aXXc', 'aXYXc'), 1, 'K')).toThrow(/overlaps/);
  const old = draft('cat sat');
  const concurrent = combine(old.edits, [revise(old, 'cat at', 'A'), revise(old, 'cat at', 'B')]);
  expect(() => inverseEdit(concurrent, 1, 'K')).toThrow(/overlaps/);
});
it('spills matching rows and columns with reverse search, names, nested arrays and XLSX exchange', async () => {
  const b = blankBook(),
    s = b.sheets[0];
  b.names.KEYS = { sheet: s.id, range: 'A1:A3' };
  b.sheets[0] = setCells(s, {
    A1: 'York',
    A2: 'Pune',
    A3: 'York',
    B1: '10',
    B2: '20',
    B3: '30',
    C1: '11',
    C2: '21',
    C3: '31',
    E1: '=XLOOKUP(A1,A1:A3,B1:C3,"None",0,-1)',
    E2: '=SUM(E1#)',
    E3: '=XLOOKUP("P*",KEYS,B1:C3,"None",2)',
    E4: '=XLOOKUP("Pune",TRANSPOSE(A1:A3),TRANSPOSE(B1:C3))',
    E6: '=TRANSPOSE(XLOOKUP(UPPER("york"),A1:A3,B1:C3))',
    E8: '=XLOOKUP("No",A1:A3,B1:C3,"missing")',
  });
  const values = calculate(b);
  const wanted = {
    E1: 30,
    F1: 31,
    E2: 61,
    E3: 20,
    F3: 21,
    E4: 20,
    E5: 21,
    E6: 10,
    E7: 11,
    E8: 'missing',
  };
  expect(values[s.id]).toMatchObject(wanted);
  const bytes = await exportBook(b, values, 'xlsx')[0].blob.arrayBuffer();
  const copy = importBook(bytes, 'book.xlsx');
  expect(calculate(copy)[copy.sheets[0].id]).toMatchObject(wanted);
});
it('prevents XLOOKUP spill collisions and rejects an incompatible return shape', () => {
  const b = blankBook(),
    s = b.sheets[0];
  b.sheets[0] = setCells(s, {
    A1: '=XLOOKUP(2,{1;2},{3,4;5,6})',
    B1: 'occupied',
    A2: '=XLOOKUP(2,{1;2},{1,2,3})',
  });
  expect(calculate(b)[s.id]).toMatchObject({ A1: '#SPILL!', B1: 'occupied', A2: '#VALUE!' });
});
async function fixture() {
  const d = await PDFDocument.create(),
    face = await d.embedFont(StandardFonts.Helvetica);
  for (const command of ['(West)Tj', '[(West ) -20 (West) -12 ( end)]TJ']) {
    const page = d.addPage();
    page.node.setFontDictionary(PDFName.of('Text'), face.ref);
    page.node.set(
      PDFName.of('Contents'),
      d.context.register(
        d.context.flateStream('q BT/Text 12 Tf 40 300 Td % (West)Tj\r\n' + command + ' ET Q'),
      ),
    );
  }
  return (await d.save()).slice().buffer as ArrayBuffer;
}
it('targets a repeat in one TJ run across pages and shifts only its own spacing', async () => {
  const input = await fixture(),
    change = {
      kind: 'text' as const,
      page: 0,
      pages: [0, 1],
      partial: true,
      find: 'West',
      text: 'Ed',
      occurrence: 3,
    };
  expect(await reviewReplacement(input, change)).toContain('West 【West → Ed】 end · Match 3 of 3');
  const doc = await PDFDocument.load(await replaceContent(input, change));
  const output = doc.getPages().map((p) => {
    const stream = p.node.Contents()!;
    const raw = doc.context.lookup('asArray' in stream ? stream.asArray()[0] : stream);
    if (!(raw instanceof PDFRawStream)) throw Error();
    return contentLines(new TextDecoder().decode(decodePDFRawStream(raw).decode())).split('\n')[4];
  });
  expect(textOperator(output[0])).toBe('West');
  const offsets: { at: number; value: string }[] = [];
  expect(textOperator(output[1], offsets)).toBe('West Ed end');
  expect(offsets.map((x) => x.at)).toEqual([5, 7]);
  await expect(replaceContent(input, { ...change, occurrence: 4 })).rejects.toThrow(/Found 3/);
  await expect(replaceContent(input, { ...change, all: true })).rejects.toThrow(/match number/);
});
it('distinguishes quoted text and comments from PDF commands and rejects unsafe streams', () => {
  expect(contentLines('BT (ET 100% (ok))Tj % fake\n ET')).toBe('BT\n(ET 100% (ok)) Tj\nET');
  expect(contentLines('q 1 0 0 1 30 20 cm/Img Do Q')).toContain('\n/Img Do\n');
  for (const stream of [
    'BI /W 1 ID a EI',
    'BT (wrong Tj ET',
    'BT [(a) Tj ET',
    '<< /Name (text) >> BDC',
    'BT (ok) Tj ET 1',
  ])
    expect(() => contentLines(stream)).toThrow();
});

it('builds a directional lookup and quotes entered text without treating it as an expression', () => {
  expect(lookupExample('B1:D9', 'He said "A"', false, true)).toBe(
    '=XLOOKUP("He said ""A""",B1:B9,C1:D9,"No match",0,-1)',
  );
  expect(lookupExample('A1:C3', '7', true, false)).toBe('=XLOOKUP(7,A1:C1,A2:C3,"No match",0,1)');
  expect(lookupExample('A1:A2', 'test', false, false)).toBe('');
  expect(lookupExample('A1:B3', '007', false, false)).toContain('"007"');
});
