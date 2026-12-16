import { alterStructure } from '../src/features/sheets/structure';
import { describe, it, expect } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import * as XLSX from 'xlsx';
import { blankBook, blankSheet, saveBook, addresses } from '../src/features/sheets/model';
import { calculate, functionNames } from '../src/features/sheets/formulas';
import {
  setCells,
  fillRange,
  pasteCells,
  sortedSheet,
  renameSheet,
} from '../src/features/sheets/operations';
import { importBook, exportBook } from '../src/features/sheets/io';
import { readNative } from '../src/features/sheets/validate';
import { getFile } from '../src/lib/storage';
import { pivot } from '../src/features/sheets/analysis';
import { templateBook } from '../src/features/sheets/templates';
const fixture = () => {
  const b = blankBook('Test');
  b.sheets[0] = setCells(b.sheets[0], {
    A1: '10',
    A2: '20',
    A3: '=SUM(A1:A2)',
    B1: 'தமிழ் café 😀',
    B2: "'00123",
    C1: '=IF(A3=30,"yes","no")',
  });
  return b;
};
describe('Sheets calculations and editing', () => {
  it('inserts and deletes rows while adjusting formulas across sheets', () => {
    const b = fixture();
    b.sheets.push(blankSheet('Other'));
    b.sheets[1].cells.A1 = { input: '=Sheet1!A3' };
    const inserted = alterStructure(b, b.sheets[0].id, 'row', 1, false);
    expect(inserted.sheets[0].cells.A4.input).toBe('=SUM(A1:A3)');
    expect(inserted.sheets[1].cells.A1.input).toBe('=Sheet1!A4');
    expect(calculate(inserted)[b.sheets[0].id].A4).toBe(30);
    const restored = alterStructure(inserted, b.sheets[0].id, 'row', 1, true);
    expect(restored.sheets[0].cells.A3.input).toBe('=SUM(A1:A2)');
  });
  it('rejects hostile native style values before preview or export', () => {
    const b = fixture();
    Object.assign(b.sheets[0].cells.A1, {
      style: { align: 'left; background:url(https://example.com)' },
    });
    expect(() => readNative(JSON.stringify(b))).toThrow(/alignment/);
  });
  it('calculates dependencies, references, names and cross-sheet expressions', () => {
    const b = fixture();
    const s = blankSheet('Sales 2026');
    s.cells.A1 = { input: "='Sheet1'!A3*2" };
    b.sheets.push(s);
    b.names.TOTAL = { sheet: b.sheets[0].id, range: 'A1:A2' };
    b.sheets[0].cells.C2 = { input: '=SUM(TOTAL)' };
    const r = calculate(b);
    expect(r[b.sheets[0].id]).toMatchObject({ A3: 30, C1: 'yes', C2: 30 });
    expect(r[s.id].A1).toBe(60);
    expect(functionNames.length).toBeGreaterThan(400);
  });
  it.each([
    ['=AVERAGE(2,4)', 3],
    ['=ROUND(1.234,2)', 1.23],
    ['=PMT(0.01,12,1000)', -88.8487886783416],
    ['=COUNTIF(A1:A2,">10")', 1],
    ['=VLOOKUP(20,A1:B2,2,FALSE)', '00123'],
    ['=DATE(2026,1,1)', 46023],
    ['=LEN("Tamil")', 5],
  ])('evaluates %s', (f, v) => {
    const b = fixture();
    b.sheets[0].cells.D1 = { input: f };
    const r = calculate(b)[b.sheets[0].id].D1;
    if (typeof v === 'number') expect(r).toBeCloseTo(v, 5);
    else expect(r).toBe(v);
  });
  it('reports cycles, unknown and blocked external formulas without fetching', () => {
    const b = fixture();
    b.sheets[0] = setCells(b.sheets[0], {
      A1: '=A2',
      A2: '=A1',
      D1: '=WEBSERVICE("https://example.com")',
      E1: '=NO_SUCH_FORMULA(1)',
    });
    const r = calculate(b)[b.sheets[0].id];
    expect(String(r.A1)).toMatch(/^#/);
    expect(String(r.D1)).toMatch(/^#/);
    expect(String(r.E1)).toMatch(/^#/);
  });
  it('fills relative and absolute references without altering quoted strings', () => {
    let s = blankSheet();
    s = setCells(s, { B1: '=A1+$A$1+LEN("A1")' });
    s = fillRange(s, 'B1:B3', 'down');
    expect(s.cells.B3.input).toBe('=A3+$A$1+LEN("A1")');
  });
  it('validates pasted cells atomically and protects sheets', () => {
    const s = blankSheet();
    s.rules = [{ range: 'A1:A3', kind: 'number', min: 0, max: 10 }];
    expect(() => pasteCells(s, 'A1', [['5'], ['11']])).toThrow(/allowed/);
    expect(s.cells).toEqual({});
    expect(() => setCells({ ...s, protected: true }, { B1: 'x' })).toThrow(/protected/);
  });
  it('sorts full rows and builds pivot summaries', () => {
    const b = blankBook();
    const s = pasteCells(b.sheets[0], 'A1', [
      ['Team', 'Sales'],
      ['B', '4'],
      ['A', '2'],
      ['B', '6'],
    ]);
    b.sheets[0] = s;
    const r = calculate(b);
    const sorted = sortedSheet(s, 'A2:B4', 0, false, r);
    expect(sorted.cells.A2.input).toBe('A');
    expect(sorted.cells.B2.input).toBe('2');
    const p = pivot(s, 'A1:B4', 0, 1, 'sum', r);
    expect(p.cells.A2.input).toBe('B');
    expect(p.cells.B2.input).toBe('10');
  });
  it('renames sheet references, preserves strings and persists real native saves', async () => {
    let b = fixture();
    b.sheets.push(blankSheet('Other'));
    b.sheets[1].cells.A1 = { input: '=Sheet1!A3+LEN("Sheet1!A1")' };
    b = renameSheet(b, b.sheets[0].id, 'Renamed');
    expect(b.sheets[1].cells.A1.input).toBe('=\'Renamed\'!A3+LEN("Sheet1!A1")');
    await saveBook(b);
    const file = await getFile(b.id);
    expect(readNative(await file!.blob.text()).sheets[0].cells.A3.input).toBe('=SUM(A1:A2)');
  });
  it('rejects oversized or corrupt input and builds calculated templates', () => {
    expect(() => addresses('A1:ALL50000')).toThrow(/limit/);
    expect(() => importBook(new TextEncoder().encode('broken').buffer, 'broken.xlsx')).toThrow();
    const b = templateBook('Monthly budget');
    expect(calculate(b)[b.sheets[0].id].D5).toBe(130);
  });
});
describe('Sheets exports', () => {
  it('refuses XLS formula loss unless a values-only copy is explicitly selected', async () => {
    const b = fixture(),
      r = calculate(b);
    expect(() => exportBook(b, r, 'xls')).toThrow(/cannot preserve formulas/);
    const o = exportBook(b, r, 'xls', false, true)[0];
    const restored = importBook(await o.blob.arrayBuffer(), o.name);
    expect(restored.sheets[0].cells.A3.input).toBe('30');
    expect(restored.sheets[0].cells.B1.input).toBe('தமிழ் café 😀');
    expect(b.sheets[0].cells.A3.input).toBe('=SUM(A1:A2)');
  });
  it.each(['xlsx', 'ods', 'json', 'opensheet'])(
    'round trips values, Unicode, sheets and formulas in %s',
    async (format) => {
      const b = fixture();
      b.sheets.push(blankSheet('Second'));
      b.sheets[1].cells.A1 = { input: '=3*7' };
      const r = calculate(b);
      const out = exportBook(b, r, format)[0];
      const restored = importBook(await out.blob.arrayBuffer(), out.name);
      expect(restored.sheets).toHaveLength(2);
      expect(restored.sheets[0].cells.A3.input).toBe('=SUM(A1:A2)');
      expect(restored.sheets[0].cells.B1.input).toBe('தமிழ் café 😀');
      expect(calculate(restored)[restored.sheets[1].id].A1).toBe(21);
      expect(b.sheets[0].cells.A1.input).toBe('10');
    },
  );
  it.each(['csv', 'tsv'])(
    'exports every worksheet as %s and distinguishes formula text',
    async (format) => {
      const b = fixture();
      b.sheets.push(blankSheet('Second'));
      b.sheets[1].cells.A1 = { input: '42' };
      const out = exportBook(b, calculate(b), format);
      expect(out).toHaveLength(2);
      expect(await out[0].blob.text()).toContain('30');
      expect(await exportBook(b, calculate(b), format, true)[0].blob.text()).toContain(
        '=SUM(A1:A2)',
      );
    },
  );
  it('writes actual XLSX styles, cached formula values, comments and validation', async () => {
    const b = fixture(),
      s = b.sheets[0];
    s.cells.A1.style = { bold: true, color: '#ff0000', background: '#ffeeaa', format: '0.00' };
    s.cells.A1.comment = 'Review';
    s.rules = [{ range: 'D1:D3', kind: 'list', values: ['Yes', 'No'] }];
    s.freeze = 1;
    const out = exportBook(b, calculate(b), 'xlsx')[0];
    const bytes = new Uint8Array(await out.blob.arrayBuffer()),
      zip = unzipSync(bytes);
    expect(strFromU8(zip['xl/styles.xml'])).toContain('FFff0000');
    expect(strFromU8(zip['xl/worksheets/sheet1.xml'])).toContain('dataValidation');
    expect(strFromU8(zip['xl/worksheets/sheet1.xml'])).toContain('state="frozen"');
    const parsed = XLSX.read(bytes, { type: 'array', cellStyles: true });
    expect(parsed.Sheets.Sheet1.A3.v).toBe(30);
    expect(parsed.Sheets.Sheet1.A1.c?.[0].t).toBe('Review');
    const restored = importBook(await out.blob.arrayBuffer(), out.name);
    expect(restored.sheets[0].cells.A1.style).toMatchObject({
      bold: true,
      color: '#ff0000',
      background: '#ffeeaa',
    });
    expect(restored.sheets[0].freeze).toBe(1);
  });
});

it('creates unique sheet names after deletion and rejects misleading chart values', async () => {
  const { uniqueSheetName } = await import('../src/features/sheets/model');
  const { chartOptions } = await import('../src/features/sheets/chartOptions');
  const b = blankBook();
  b.sheets.push(blankSheet('Sheet3'));
  expect(uniqueSheetName(b)).toBe('Sheet2');
  const s = setCells(b.sheets[0], { A1: 'Label', B1: 'Amount', A2: 'Rent', B2: '=1/0' });
  b.sheets[0] = s;
  expect(() =>
    chartOptions({ id: 'chart', title: 'Errors', kind: 'Column', range: 'A1:B2' }, s, calculate(b)),
  ).toThrow('numeric column');
});
