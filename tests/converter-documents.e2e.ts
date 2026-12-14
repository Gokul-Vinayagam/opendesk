import { test, expect } from '@playwright/test';
import { files, finish, bulk } from './converter-helpers';
test.setTimeout(180000);
test.use({ actionTimeout: 15000 });
import { PDFDocument } from 'pdf-lib';
import { unzipSync, strFromU8 } from 'fflate';
import * as XLSX from 'xlsx';
import { documentFixtures, phrase } from './converter-fixtures';
import { rtfText } from '../src/features/converter/rtf';
for (const sources of [
  ['docx', 'odt', 'rtf'],
  ['txt', 'html', 'md', 'opendoc'],
] as const)
  test(
    'document matrix ' + sources.join(', ') + ' exports valid Unicode files',
    async ({ page }) => {
      const source = await documentFixtures();
      const targets = ['docx', 'odt', 'rtf', 'txt', 'html', 'md', 'pdf', 'zip'];
      const inputs = sources.flatMap((s) =>
        targets.map((target) => ({ name: s + '-' + target + '.' + s, buffer: source[s], target })),
      );
      await files(page, inputs);
      await finish(page, inputs.length);
      const archive = await bulk(page);
      expect(Object.keys(archive)).toHaveLength(inputs.length);
      for (const [name, bytes] of Object.entries(archive)) {
        const ext = name.split('.').pop();
        if (ext === 'pdf')
          expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(0);
        else if (ext === 'docx')
          expect(strFromU8(unzipSync(bytes)['word/document.xml'])).toContain(phrase);
        else if (ext === 'odt')
          expect(strFromU8(unzipSync(bytes)['content.xml'])).toContain(phrase);
        else if (ext === 'zip') expect(Object.keys(unzipSync(bytes))).toHaveLength(1);
        else if (ext === 'rtf') expect(rtfText(strFromU8(bytes))).toContain(phrase);
        else expect(strFromU8(bytes)).toContain(phrase);
      }
    },
  );
test('spreadsheet batch preserves sheets and formulas, saves copies and history', async ({
  page,
}) => {
  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Name', 'Value'],
    [phrase, 42],
    ['Formula', 84],
  ]);
  sheet.B3.f = 'B2*2';
  XLSX.utils.book_append_sheet(book, sheet, 'First');
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Second sheet']]), 'Second');
  const buffer = Buffer.from(XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Uint8Array);
  await files(
    page,
    ['xlsx', 'json', 'csv', 'html', 'pdf'].map((target) => ({
      name: 'book-' + target + '.xlsx',
      buffer,
      target,
    })),
  );
  await finish(page, 5);
  const archive = await bulk(page);
  expect(Object.keys(archive)).toHaveLength(6);
  for (const [name, data] of Object.entries(archive)) {
    if (name.endsWith('.xlsx')) {
      const out = XLSX.read(data, { type: 'array' });
      expect(out.SheetNames).toEqual(['First', 'Second']);
      expect(out.Sheets.First.B3.f).toBe('B2*2');
    }
    if (name.endsWith('.json')) expect(JSON.parse(strFromU8(data)).sheets).toHaveLength(2);
  }
  await page.reload();
  await expect(page.locator('.converter-history>div')).toHaveCount(5);
  await page.goto('/');
  await expect(page.locator('.file-name')).toHaveCount(6);
});
