import { expect, it } from 'vitest';
import { blankBook } from '../src/features/sheets/model';
import { exportBook, importBook } from '../src/features/sheets/io';
import { calculate } from '../src/features/sheets/formulas';
import { buildPivot } from '../src/features/sheets/pivot';
import { unzipSync, strFromU8, zipSync, strToU8 } from 'fflate';
function sample() {
  const b = blankBook(),
    s = b.sheets[0];
  s.name = 'Sales & returns';
  s.cells = {
    B2: { input: 'Team' },
    C2: { input: 'Sales' },
    B3: { input: 'East' },
    C3: { input: '5' },
    B4: { input: 'West' },
    C4: { input: '7' },
    B5: { input: 'East' },
    C5: { input: '4' },
  };
  const spec = {
    source: s.id,
    range: 'B2:C5',
    row: 1,
    value: 2,
    metric: 'sum' as const,
    order: 'source' as const,
    share: 'value' as const,
    totals: true,
    filtered: false,
  };
  b.sheets.push(buildPivot(b, spec, calculate(b)));
  return b;
}
it('exports linked XLSX cache relationships and restores the native source id', async () => {
  const b = sample(),
    values = calculate(b);
  const data = await exportBook(b, values, 'xlsx', false, false, true)[0].blob.arrayBuffer();
  const parts = unzipSync(new Uint8Array(data));
  expect(strFromU8(parts['xl/pivotCache/pivotCacheRecords2.xml'])).toContain('count="3"');
  const imported = importBook(data, 'linked.xlsx');
  expect(imported.sheets[1].pivot).toMatchObject({
    source: imported.sheets[0].id,
    row: 1,
    value: 2,
    range: 'B2:C5',
  });
  expect(imported.sheets[1].cells.B2.input).toBe('9');
  const path = 'xl/worksheets/sheet2.xml';
  parts[path] = strToU8(strFromU8(parts[path]).replace('<v>9</v>', '<v>12</v>'));
  const edited = importBook(zipSync(parts).slice().buffer, 'changed.xlsx');
  expect(edited.sheets[1].pivot).toBeUndefined();
  expect(edited.sheets[1].cells.B2.input).toBe('12');
});
it('keeps caches out of static exports and refuses stale or unsupported reports', async () => {
  const b = sample();
  const bytes = await exportBook(b, calculate(b), 'xlsx')[0].blob.arrayBuffer();
  expect(Object.keys(unzipSync(new Uint8Array(bytes))).some((k) => k.includes('/pivot'))).toBe(
    false,
  );
  b.sheets[0].cells.C3.input = '8';
  expect(() => exportBook(b, calculate(b), 'xlsx', false, false, true)).toThrow(/Refresh/);
  b.sheets[1].pivot!.metric = 'median';
  expect(() => exportBook(b, calculate(b), 'xlsx', false, false, true)).toThrow(/numeric/);
});

it('preserves display order separately from source indexes and maps statistical measures', async () => {
  for (const metric of [
    'population variance',
    'variance',
    'population stdev',
    'numeric count',
  ] as const) {
    const book = sample(),
      source = book.sheets[0];
    source.cells.B3.input = 'West';
    source.cells.B4.input = 'East';
    source.cells.B6 = { input: 'East' };
    source.cells.C6 = { input: '10' };
    const spec = { ...book.sheets[1].pivot!, metric, range: 'B2:C6', order: 'label' as const };
    book.sheets[1] = buildPivot(book, spec, calculate(book));
    const bytes = await exportBook(
      book,
      calculate(book),
      'xlsx',
      false,
      false,
      true,
    )[0].blob.arrayBuffer();
    const part = strFromU8(unzipSync(new Uint8Array(bytes))['xl/pivotTables/pivotTable2.xml']);
    expect(part).toContain('<item x="1"/><item x="0"/>');
    const loaded = importBook(bytes, 'sorted.xlsx').sheets[1];
    expect(loaded.pivot).toMatchObject({ metric, order: 'label' });
    expect(loaded.cells.A2.input).toBe('East');
  }
});

it('preserves sparse cross-tab axes, sorted rows and optional totals in refreshable XLSX', async () => {
  for (const totals of [true, false]) {
    const book = sample(),
      source = book.sheets[0];
    for (const [i, input] of ['Channel', 'Web', 'Shop', 'Shop'].entries())
      source.cells['D' + (i + 2)] = { input };
    const spec = {
      ...book.sheets[1].pivot!,
      range: 'B2:D5',
      column: 3,
      totals,
      order: 'descending' as const,
    };
    book.sheets[1] = buildPivot(book, spec, calculate(book));
    const bytes = await exportBook(
      book,
      calculate(book),
      'xlsx',
      false,
      false,
      true,
    )[0].blob.arrayBuffer();
    const parts = unzipSync(new Uint8Array(bytes));
    const table = strFromU8(parts['xl/pivotTables/pivotTable2.xml']);
    expect(table).toContain(totals ? 'ref="A1:D4"' : 'ref="A1:C3"');
    expect(table).toContain('<colFields count="1"><field x="2"/></colFields>');
    expect(strFromU8(parts['xl/pivotCache/pivotCacheRecords2.xml'])).toContain(
      '<r><x v="0"/><n v="4"/><x v="1"/></r>',
    );
    const loaded = importBook(bytes, 'matrix.xlsx').sheets[1];
    expect(loaded.pivot).toMatchObject({ row: 1, column: 3, value: 2, totals });
    expect(loaded.cells.C2.input).toBe('4');
    expect(loaded.cells.B3).toBeUndefined();
    expect(loaded.cells.D4?.input).toBe(totals ? '16' : undefined);
    source.cells.D4.input = 'web';
    expect(() => exportBook(book, calculate(book), 'xlsx', false, false, true)).toThrow(/Refresh/);
    book.sheets[1] = buildPivot(book, spec, calculate(book));
    expect(() => exportBook(book, calculate(book), 'xlsx', false, false, true)).toThrow(
      /capitalization/,
    );
  }
});
it('persists row, column and overall percentages in XLSX with their source definitions', async () => {
  for (const [share, code] of [
    ['row', 'percentOfRow'],
    ['column', 'percentOfCol'],
    ['total', 'percentOfTotal'],
  ] as const) {
    const b = sample(),
      s = b.sheets[0];
    ['Channel', 'Web', 'Shop', 'Shop'].forEach((input, i) => {
      s.cells['D' + (i + 2)] = { input };
    });
    const spec = { ...b.sheets[1].pivot!, range: 'B2:D5', column: 3, share };
    b.sheets[1] = buildPivot(b, spec, calculate(b));
    const bytes = await exportBook(
      b,
      calculate(b),
      'xlsx',
      false,
      false,
      true,
    )[0].blob.arrayBuffer();
    const parts = unzipSync(new Uint8Array(bytes));
    expect(strFromU8(parts['xl/pivotTables/pivotTable2.xml'])).toContain(
      'baseField="' +
        (share === 'column' ? 2 : 0) +
        '" baseItem="0" showDataAs="' +
        code +
        '" numFmtId="10"',
    );
    const report = importBook(bytes, 'percents.xlsx').sheets[1];
    expect(report.pivot?.share).toBe(share);
    expect(Number(report.cells.C2.input)).toBeCloseTo(
      4 / (share === 'row' ? 9 : share === 'column' ? 11 : 16),
    );
  }
});
