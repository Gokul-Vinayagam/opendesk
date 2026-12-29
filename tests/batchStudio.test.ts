import { numberReview } from '../src/features/workbench/numberReview';
import { it, expect } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { records, mergeBatch } from '../src/features/workbench/mergeBatch';
import { blankBook } from '../src/features/sheets/model';
import { importBook } from '../src/features/sheets/io';
import { defaultSetup, paragraph } from '../src/features/writer/model';
import { deck, item } from '../src/features/slides/model';
import { fromPptx } from '../src/features/slides/import';
import { bestGrid } from '../src/features/slides/AutoGrid';
import { calculate } from '../src/features/sheets/formulas';
import { aggregate } from '../src/features/sheets/pivotMetrics';
import { answerBook } from '../src/features/pdf/answerBook';
import { answersFromRow } from '../src/features/pdf/formData';
import { moveSpacing } from '../src/features/pdf/textOperator';
import { textRegions, combineText } from '../src/features/workbench/reconcile';
import { nestedSpans } from '../src/features/ocr/headerSpans';
import { translationChecks } from '../src/features/workbench/memory';
async function pack(name: string, data: unknown, office = true) {
  const template = { name, blob: new Blob([JSON.stringify(data)]) };
  const bytes = await mergeBatch({
    template,
    name: 'Team',
    text: 'Name\tTown\nAda\tRome\nLin\tPune',
    allowBlank: false,
    clean: true,
    office,
  });
  return unzipSync(new Uint8Array(bytes));
}
it('opens both DOCX outputs and checks header and body replacements', async () => {
  const data = {
    version: 1,
    id: 'abc',
    name: 'Report',
    setup: { ...defaultSetup, header: '{{Town}}' },
    body: { type: 'doc', content: [paragraph('For {{Name}}')] },
  };
  const files = await pack('a.opendoc', data);
  for (const [i, name, town] of [
    ['01', 'Ada', 'Rome'],
    ['02', 'Lin', 'Pune'],
  ]) {
    const parts = unzipSync(files['Team ' + i + '.docx']);
    expect(strFromU8(parts['word/document.xml'])).toContain('For ' + name);
    expect(
      Object.entries(parts).some(
        ([p, v]) => p.startsWith('word/header') && strFromU8(v).includes(town),
      ),
    ).toBe(true);
  }
  expect(data.setup.header).toBe('{{Town}}');
});
it('reopens separate XLSX copies and rejects incomplete records', async () => {
  const b = blankBook();
  b.sheets[0].cells.A1 = { input: 'Hi {{Name}}' };
  const files = await pack('a.opensheet', b);
  const opened = importBook(files['Team 02.xlsx'].slice().buffer, 'report.xlsx');
  expect(opened.sheets[0].cells.A1.input).toBe('Hi Lin');
  expect(() => records('Name\tName\nx\ty')).toThrow(/unique/);
  expect(() => records('Name\tTown\nx')).toThrow(/row 2/);
  b.sheets[0].cells.A1.input = '{{Missing}}';
  await expect(pack('a.opensheet', b)).rejects.toThrow(/Row 2/);
});
it('reimports PPTX labels and preserves distinct native IDs', async () => {
  const d = deck();
  d.slides[0].items = [{ ...item(), text: '{{Town}}' }];
  const files = await pack('a.openslides', d);
  expect(fromPptx(unzipSync(files['Team 01.pptx']), 'a.pptx').slides[0].items[0].text).toBe('Rome');
  const native = await pack('a.openslides', d, false);
  expect(JSON.parse(strFromU8(native['Team 01.openslides'])).id).not.toBe(
    JSON.parse(strFromU8(native['Team 02.openslides'])).id,
  );
});
it('fits rotated slide objects without discarding angles', () => {
  const s = deck().slides[0];
  s.items = [{ ...item(), rotation: 33 }, item(), item()];
  const result = bestGrid(s);
  expect(result).not.toBe(s);
  expect(result.items[0].rotation).toBe(33);
});
it('spills single predictor linear and exponential forecasts and counts unique pivot entries', () => {
  const b = blankBook(),
    s = b.sheets[0];
  s.cells = {
    A1: { input: '2' },
    A2: { input: '4' },
    A3: { input: '8' },
    C1: { input: '=TREND(A1:A2,,SEQUENCE(2,1,3))' },
    D1: { input: '=GROWTH(A1:A3,,SEQUENCE(2,1,4))' },
  };
  const result = calculate(b)[s.id];
  expect(result).toMatchObject({ C1: 6, C2: 8 });
  expect(result.D1).toBeCloseTo(16);
  expect(result.D2).toBeCloseTo(32);
  expect(aggregate(['a', 'a', 'b', 'c', ''], 'unique count')).toBe(2);
});
it('maps kerning to word boundaries without guessing inside a changed word', () => {
  expect(moveSpacing([{ at: 5, value: '12' }], 'East Coast', 'East Coast', 'New York')).toEqual([
    { at: 4, value: '12' },
  ]);
  expect(
    moveSpacing([{ at: 2, value: '12' }], 'East Coast', 'East Coast', 'New York'),
  ).toBeUndefined();
});
it('builds and reads a form workbook without executing formula-like answers', () => {
  const fields = [
    { name: 'Name', value: '=1+1', kind: 'text' as const, options: [], readOnly: false },
    { name: 'Agreed', value: true, kind: 'checkbox' as const, options: [], readOnly: false },
  ];
  const b = answerBook(fields, true),
    s = b.sheets[0];
  expect(s.rules[0].values).toEqual(['Yes', 'No']);
  expect(answersFromRow(fields, calculate(b)[s.id], 2, 1)).toEqual([
    { name: 'Name', value: '=1+1' },
    { name: 'Agreed', value: true },
  ]);
  expect(answerBook(fields).sheets[0].cells.A2).toBeUndefined();
});
it('keeps nested OCR spans inside parent groups', () => {
  const rows = [
    ['A', 'Shop', '1'],
    ['', '', '3'],
    ['B', 'Dept', '2'],
    ['', '', '5'],
  ];
  expect(nestedSpans(rows, 0, false, 2)).toEqual([
    { r: 0, end: 1, column: 0 },
    { r: 2, end: 3, column: 0 },
    { r: 0, end: 1, column: 1 },
    { r: 2, end: 3, column: 1 },
  ]);
});
it('preserves matching text and checks changed numeric values in translations', () => {
  const regions = textRegions(['Title', 'A', 'End'], ['Title', 'B', 'End']);
  expect(combineText(regions, ['C'])).toBe('Title\nC\nEnd');
  expect(
    translationChecks('Price 150 {{name}}', 'Price 150 {{name}}|Prix 100 {{nom}}').result,
  ).toContain('numbers, placeholders');
});

it('compares reported values across sources while ignoring sentence indices', () => {
  const hits = numberReview([
    '[3] Price is 45.\n[7] Price is 46.',
    '[1] Price is 45.',
    '[2] Orders reached 54.',
  ]);
  expect(hits).toHaveLength(1);
  expect(hits[0].map((v) => v.values)).toEqual(['45', '46', '45']);
  expect(numberReview(['[4] Price is 45.', '[2] Price is 45.'])).toHaveLength(0);
});
