import { it, expect } from 'vitest';
import { blankBook, blankSheet } from '../src/features/sheets/model';
import { calculate } from '../src/features/sheets/formulas';
import { pasteCells, setCells } from '../src/features/sheets/operations';
import { buildPivot, checkSpec, type PivotSpec } from '../src/features/sheets/pivot';
import { alterStructure } from '../src/features/sheets/structure';
import { importBook, exportBook } from '../src/features/sheets/io';
import { readNative } from '../src/features/sheets/validate';
import { choiceInput, dateSerial } from '../src/features/sheets/cellRules';
import { readRules } from '../src/features/sheets/xlsxRules';
import { strFromU8, unzipSync } from 'fflate';

function sample() {
  const book = blankBook();
  const s = pasteCells(book.sheets[0], 'A1', [
    ['Region', 'Revenue', 'Team'],
    ['West', '100', 'A'],
    ['East', '40', 'A'],
    ['West', '20', 'B'],
    ['West', '=20+20', 'B'],
  ]);
  book.sheets[0] = s;
  const options: PivotSpec = {
    source: s.id,
    range: 'A1:C5',
    row: 0,
    column: 2,
    value: 1,
    metric: 'sum',
    order: 'source',
    filtered: false,
    totals: true,
    share: 'value',
  };
  const get = (settings: Partial<PivotSpec> = {}) =>
    buildPivot(book, { ...options, ...settings }, calculate(book));
  return { book, s, options, get };
}
it('creates linked two-way summaries and recalculates totals from observations', () => {
  const { book, s, options, get } = sample();
  const p = get();
  expect(p.cells.D2.input).toBe('160');
  expect(p.cells.C2.input).toBe('60');
  expect(p.cells.D4.input).toBe('200');
  expect(get({ metric: 'average' }).cells.D4.input).toBe('50');
  expect(get({ metric: 'median' }).cells.D4.input).toBe('40');
  expect(get({ metric: 'lower quartile' }).cells.D4.input).toBe('35');
  expect(get({ metric: 'upper quartile' }).cells.D4.input).toBe('55');
  expect(get({ metric: 'range' }).cells.D4.input).toBe('80');
  expect(get({ metric: 'distinct' }).cells.D4.input).toBe('3');
  expect(get({ metric: 'variance' }).cells.C2.input).toBe('200');
  expect(Number(get({ metric: 'stdev' }).cells.C2.input)).toBeCloseTo(Math.sqrt(200));
  expect(get({ share: 'row' }).cells.B2.input).toBe('0.625');
  expect(get({ share: 'total' }).cells.B2.style?.format).toBe('0.00%');
  expect(get({ share: 'total' }).cells.B2.input).toBe('0.5');
  expect(get({ order: 'label' }).cells.A2.input).toBe('East');
  expect(get({ order: 'descending' }).cells.A2.input).toBe('West');
  s.filters = { 2: 'B' };
  expect(get({ filtered: true }).cells.B2.input).toBe('60');
  book.sheets.push(p);
  const copy = readNative(JSON.stringify(book));
  copy.sheets[0].cells.B2.input = '500';
  const next = buildPivot(copy, options, calculate(copy), p.id);
  expect(next.cells.D2.input).toBe('560');
  expect(next.id).toBe(p.id);
  expect(p.cells.D2.input).toBe('160');
  expect(() => setCells(p, { A1: 'overwrite' })).toThrow('protected');
});
it('tracks inserted fields, rejects deleted fields and never evaluates formula-like labels', () => {
  const { book, s, get, options } = sample();
  s.cells.A2.input = "'=1+2";
  const p = get();
  expect(p.cells.A2.input).toBe("'=1+2");
  book.sheets.push(p);
  const next = alterStructure(book, s.id, 'column', 1, false);
  expect(next.sheets[1].pivot).toMatchObject({ range: 'A1:D5', row: 0, value: 2, column: 3 });
  expect(() => alterStructure(book, s.id, 'column', 1, true)).toThrow('linked pivot');
  expect(() => checkSpec({ ...options, row: 7 })).toThrow('columns');
  expect(() => buildPivot({ ...book, sheets: [p] }, options, {}, p.id)).toThrow('missing');
});
it('round-trips XLSX validation, dates, conditional formatting, named ranges and print settings', async () => {
  const { book, s } = sample();
  s.name = "Team's results";
  s.rules = [
    { range: 'D2:D20', kind: 'list', values: ['A&B', 'தமிழ்', '"ok"'] },
    { range: 'B2:B4', kind: 'number', min: 0, max: 150, whole: true },
    { range: 'E2:E3', kind: 'date' },
  ];
  s.cells.E2 = { input: '2024-02-29' };
  s.cells.D2 = { input: 'A&B' };
  s.cells.B2.comment = 'Check';
  s.freeze = 1;
  s.freezeCols = 1;
  s.printArea = 'A1:E9';
  s.landscape = true;
  s.conditions = [
    { operator: 'greater', range: 'B2:B5', value: '50', color: '#112233' },
    { operator: 'equal', range: 'D2:D4', value: 'A&B', color: '#ffcc00' },
  ];
  book.names.REVENUE = { sheet: s.id, range: 'B2:B5' };
  book.sheets.push({ ...blankSheet('Extra'), printArea: 'A1:B3' });
  const file = exportBook(book, calculate(book), 'xlsx')[0];
  const data = await file.blob.arrayBuffer();
  const xml = strFromU8(unzipSync(new Uint8Array(data))['xl/worksheets/sheet1.xml']);
  expect(xml.indexOf('<conditionalFormatting')).toBeLessThan(xml.indexOf('<dataValidations'));
  expect(xml.indexOf('<dataValidations')).toBeLessThan(xml.indexOf('<pageSetup'));
  expect(xml.indexOf('<pageSetup')).toBeLessThan(xml.indexOf('<ignoredErrors'));
  const saved = importBook(data, file.name);
  expect(saved.sheets[0].rules).toEqual(s.rules);
  expect(saved.sheets[0].conditions).toEqual(s.conditions);
  expect(saved.sheets[0]).toMatchObject({
    printArea: 'A1:E9',
    landscape: true,
    freeze: 1,
    freezeCols: 1,
  });
  expect(saved.sheets[1].printArea).toBe('A1:B3');
  expect(saved.sheets[0].cells.E2.input).toBe('2024-02-29');
  expect(saved.names).toEqual({ REVENUE: { sheet: saved.sheets[0].id, range: 'B2:B5' } });
  expect(() => setCells(saved.sheets[0], { B2: '10.5' })).toThrow('numeric range');
  expect(() => setCells(saved.sheets[0], { E2: '2023-02-29' })).toThrow('date');
  expect(() => setCells(saved.sheets[0], { D2: 'missing' })).toThrow('listed value');
});
it('skips unsupported spreadsheet formulas with a notice and handles multiple target areas', () => {
  const book = blankBook(),
    s = book.sheets[0];
  readRules(
    '<dataValidations><dataValidation type="list" sqref="$A$1:$A$4 B2"><formula1>"Yes,No"</formula1></dataValidation><dataValidation type="list" sqref="C1"><formula1>Other!A1:A9</formula1></dataValidation></dataValidations>',
    s,
    [],
    book,
  );
  expect(s.rules.map((r) => r.range)).toEqual(['A1:A4', 'B2']);
  expect(book.importWarnings).toHaveLength(1);
  expect(choiceInput('=1+1')).toBe("'=1+1");
  expect(choiceInput('007')).toBe("'007");
  expect(dateSerial('1900-01-01')).toBe(1);
  expect(dateSerial('1900-03-01')).toBe(61);
  s.rules = [{ range: 'A1', kind: 'list', values: ['One,Two'] }];
  expect(() => exportBook(book, calculate(book), 'xlsx')).toThrow('Excel lists');
});
