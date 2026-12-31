import PptxGenJS from 'pptxgenjs';
import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { strFromU8, unzipSync } from 'fflate';
import { documentFixtures, phrase } from './converter-fixtures';

test('reviewed replacements keep styled Office content and select only the copies for transfer', async ({
  page,
}) => {
  test.setTimeout(75000);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await page.goto('/');
  const { docx, txt } = await documentFixtures();
  await page.getByLabel('Choose files to open').setInputFiles([
    {
      name: 'brief.docx',
      buffer: docx,
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    },
    { name: 'memo.txt', buffer: txt, mimeType: 'text/plain' },
    { name: 'skip.txt', buffer: txt, mimeType: 'text/plain' },
  ]);
  await expect(page.locator('.file-name')).toHaveCount(3);
  await page.goto('/collections/');
  await expect(page.locator('.collection-table article')).toHaveCount(3);
  await page.getByLabel('Select results').check();
  await button('Replace across files').click();
  const dialog = page.getByRole('dialog', { name: 'Replace across files' });
  await dialog.getByLabel('Find text').fill('Converter');
  await dialog.getByLabel('Replace with').fill('Review');
  await button('Preview changes').click();
  await expect(dialog.locator('ins')).toHaveCount(3, { timeout: 20000 });
  await dialog.getByLabel('Replace with').fill('Revised');
  await expect(button('Save selected copies')).toHaveCount(0);
  await button('Preview changes').click();
  await dialog.getByRole('checkbox', { name: /skip.txt/ }).uncheck();
  await dialog.getByLabel('Create local review draft with excerpts').check();
  await button('Save selected copies').click();
  await expect(dialog.getByRole('status')).toContainText('Saved 2 copies');
  await expect(dialog.getByText('Open review draft')).toHaveAttribute('href', /room=Review/);
  await button('Close dialog').click();
  await expect(page.locator('.collection-table article')).toHaveCount(5);
  await button('ZIP').click();
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download ZIP/ }).click();
  const zip = unzipSync(await readFile(await (await download).path()));
  const files = Object.fromEntries(
    Object.entries(zip).map(([name, data]) => [name.slice(4), data]),
  );
  expect(Object.keys(files).sort()).toEqual(['Revised brief.docx', 'Revised memo.txt']);
  const updated = phrase.replace('Converter', 'Revised');
  expect(strFromU8(files['Revised memo.txt'])).toBe(updated);
  const xml = strFromU8(unzipSync(files['Revised brief.docx'])['word/document.xml']);
  expect(xml).toContain(updated);
  expect(xml).toContain('<w:b');
});

import * as XLSX from 'xlsx';
import { PDFDocument } from 'pdf-lib';
test('workbook, PowerPoint and PDF field changes feed a local review draft', async ({ page }) => {
  test.setTimeout(75000);
  const pptx = new PptxGenJS();
  pptx.addSlide().addText('Slide text 13579', { x: 1, y: 2, w: 5, h: 1 });
  const deck = await pptx.write({ outputType: 'arraybuffer' });
  if (!(deck instanceof ArrayBuffer)) throw Error('Could not generate slides.');
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    book,
    XLSX.utils.aoa_to_sheet([['Slide', 13579, { t: 'n', v: 13579, f: 'B1' }]]),
    'Team',
  );
  const pdf = await PDFDocument.create();
  const field = pdf.getForm().createTextField('Topic');
  field.addToPage(pdf.addPage());
  field.setText('Slide');
  await page.goto('/');
  await page.getByLabel('Choose files to open').setInputFiles([
    {
      name: 'data.xlsx',
      buffer: XLSX.write(book, { type: 'buffer', bookType: 'xlsx', bookSST: true }) as Buffer,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    },
    {
      name: 'deck.pptx',
      buffer: Buffer.from(deck),
      mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    },
    { name: 'form.pdf', buffer: Buffer.from(await pdf.save()), mimeType: 'application/pdf' },
  ]);
  await expect(page.locator('.file-name')).toHaveCount(3);
  await page.goto('/collections/');
  await expect(page.locator('.collection-table article')).toHaveCount(3);
  await page.getByLabel('Select results').check();
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  await click('Replace across files');
  const dialog = page.getByRole('dialog', { name: 'Replace across files' });
  await dialog.getByLabel('Replacement mode').selectOption('pairs');
  await dialog.locator('textarea').fill('Slide|Brief\n13579|24680');
  await dialog.getByLabel('Edit PDF form values instead of page text').check();
  await click('Preview changes');
  await expect(dialog.locator('ins')).toHaveCount(3, { timeout: 25000 });
  await expect(dialog.getByRole('checkbox', { name: /data.xlsx/ })).toHaveAccessibleName(
    /1 changes?/,
  );
  await dialog.getByLabel('Create local review draft with excerpts').check();
  await click('Save selected copies');
  await dialog.getByText('Open review draft').click();
  await click('Open shared draft');
  await expect(page.getByLabel('Shared text', { exact: true })).toHaveValue(/Brief text 24680/);
});
