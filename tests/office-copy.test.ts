import { it, expect } from 'vitest';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import * as XLSX from 'xlsx';
import { officeSource, updateSheet, recalculate } from '../src/features/files/officeCopy';
import { textRuns, patchSlide } from '../src/features/slides/preserve';
import { documentFixtures, phrase } from './converter-fixtures';

it('edits real DOCX text with styles and surrounding XML unchanged', async () => {
  const parts = unzipSync((await documentFixtures()).docx);
  const file = officeSource(parts, 'file.docx');
  const run = textRuns(file, 0)[0];
  expect(run).toMatchObject({ bold: true, text: phrase });
  const before = parts[file.paths[0]];
  expect(strFromU8(patchSlide(before, new Map([[run.index, 'A & B']]), true))).toBe(
    strFromU8(before).replace(phrase, 'A &amp; B'),
  );
  parts['word/settings.xml'] = strToU8(
    '<settings><documentProtection enforcement="1"/></settings>',
  );
  expect(() => officeSource(parts, file.name)).toThrow(/restrictions/);
});
function workbook() {
  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([['one', 'one', 123, { t: 'n', v: 246, f: 'C1*2' }]]);
  XLSX.utils.book_append_sheet(book, sheet, 'Sales');
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Other']]), 'Notes');
  return officeSource(
    unzipSync(
      new Uint8Array(
        XLSX.write(book, { type: 'array', bookSST: true, bookType: 'xlsx' }) as ArrayBuffer,
      ),
    ),
    'sales.xlsx',
  );
}
it('preserves other cells sharing a string, formulas and sheets, treating equals input as literal text', () => {
  const src = workbook();
  const part = src.paths[0];
  expect(textRuns(src, 0).map((r) => r.text)).toEqual(['one', 'one', '123']);
  const entries = {
    ...src.entries,
    [part]: updateSheet(
      src,
      0,
      new Map([
        [0, '=தமிழ் & 2'],
        [2, '432'],
      ]),
    ),
  };
  recalculate(entries);
  const copy = XLSX.read(zipSync(entries), { type: 'array' });
  expect(copy.Sheets.Sales.A1.v).toBe('=தமிழ் & 2');
  expect(copy.Sheets.Sales.A1.f).toBeUndefined();
  expect(copy.Sheets.Sales.B1.v).toBe('one');
  expect(copy.Sheets.Sales.C1.v).toBe(432);
  expect(copy.Sheets.Sales.D1.f).toBe('C1*2');
  expect(copy.Sheets.Notes.A1.v).toBe('Other');
  expect(textRuns(src, 0)[0].text).toBe('one');
  expect(strFromU8(entries['xl/workbook.xml'])).toContain('fullCalcOnLoad="1"');
});
it('rejects changes to formulas, invalid numbers and restricted sheets', () => {
  const source = workbook();
  expect(() => updateSheet(source, 0, new Map([[3, '1']]))).toThrow(/Cannot edit/);
  expect(() => updateSheet(source, 0, new Map([[2, '12a']]))).toThrow(/number/);
  const path = source.paths[0];
  source.entries[path] = strToU8(
    strFromU8(source.entries[path]).replace(
      '</worksheet>',
      '<sheetProtection sheet="1"/></worksheet>',
    ),
  );
  expect(() => textRuns(source, 0)).toThrow(/Protected/);
});
import { scan } from '../src/features/slides/scan';
it('previews workbook replacements atomically without modifying formula cells or sources', async () => {
  const src = workbook(),
    signal = new AbortController().signal;
  const result = await scan(
    src,
    new Map(),
    { find: 'ONE', replacement: '$&', exact: false },
    signal,
  );
  expect(result.count).toBe(2);
  expect([...result.next.get(0)!.values()]).toEqual(['$&', '$&']);
  expect(textRuns(src, 0)[0].text).toBe('one');
  await expect(
    scan(src, new Map(), { find: '123', replacement: 'oops', exact: true }, signal),
  ).rejects.toThrow(/number/);
});
