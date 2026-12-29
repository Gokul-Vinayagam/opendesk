import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { documentFixtures, phrase, presentationFixtures } from './converter-fixtures';
import { strFromU8, unzipSync } from 'fflate';
import * as XLSX from 'xlsx';
import { PDFDocument } from 'pdf-lib';
test.setTimeout(75000);
async function open(page: Page, name: string, buffer: Buffer) {
  await page.goto('/');
  await page
    .getByLabel('Choose a file to edit')
    .setInputFiles({ name, buffer, mimeType: 'application/octet-stream' });
}
async function save(page: Page, ext: string) {
  await page.getByRole('button', { name: 'Save ' + ext + ' copy' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download ' + ext }).click();
  const bytes = await readFile(await (await download).path());
  await page.getByRole('button', { name: 'Close text editor' }).click();
  await expect(page.locator('.file-name')).toHaveCount(2);
  return bytes;
}
test('Word quick edit downloads a styled DOCX copy and retains the original', async ({ page }) => {
  const { docx } = await documentFixtures();
  await open(page, 'styled.docx', docx);
  const field = page.getByLabel('Text 1', { exact: true });
  await expect(field).toHaveValue(phrase);
  await field.fill('Edited & reviewed');
  const file = unzipSync(await save(page, 'DOCX'));
  const original = unzipSync(docx);
  expect(strFromU8(file['word/document.xml'])).toBe(
    strFromU8(original['word/document.xml']).replace(phrase, 'Edited &amp; reviewed'),
  );
  expect(file['word/styles.xml']).toEqual(original['word/styles.xml']);
});
test('Excel quick edit keeps sibling string cells and the formula in a downloaded copy', async ({
  page,
}) => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    book,
    XLSX.utils.aoa_to_sheet([['Shared', 'Shared', 123, { t: 'n', f: 'C1+1', v: 124 }]]),
    'Budget',
  );
  await open(
    page,
    'budget.xlsx',
    Buffer.from(
      XLSX.write(book, { type: 'buffer', bookType: 'xlsx', bookSST: true }) as Uint8Array,
    ),
  );
  await page.getByLabel('A1 · Text').fill('தமிழ்');
  await page.getByLabel('C1 · Number').fill('456');
  const sheet = XLSX.read(await save(page, 'XLSX'), { type: 'buffer' }).Sheets.Budget;
  expect([sheet.A1.v, sheet.B1.v, sheet.C1.v, sheet.D1.f]).toEqual(['தமிழ்', 'Shared', 456, 'C1+1']);
});
test('compact desktop keeps thumbnails left and supports direct slide edits', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 760 });
  await open(page, 'sample.pptx', presentationFixtures().pptx);
  await page.getByRole('button', { name: 'Create editable copy' }).click();
  const area = page.locator('.slide-workspace > .slide-stage');
  await expect(area).toBeVisible();
  const nav = await page.locator('.deck-film').boundingBox();
  const canvas = await area.boundingBox();
  expect(nav!.x + nav!.width).toBeLessThanOrEqual(canvas!.x);
  expect(canvas!.width).toBeGreaterThan(540);
  await area.getByRole('button', { name: /Slide text 13579/ }).press('Enter');
  const input = page.getByLabel('Edit slide text', { exact: true });
  await input.fill('Changed on the slide');
  await input.press('Escape');
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
  await page.reload();
  await expect(area).toContainText('Changed on the slide');
});
test('PDF text picker and editable page copy in Writer', async ({ page }) => {
  const doc = await PDFDocument.create();
  doc.addPage().drawText('Ready for editing', { x: 30, y: 350 });
  await open(page, 'copy.pdf', Buffer.from(await doc.save()));
  await expect(page.getByRole('img', { name: 'Page 1', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByLabel('Pick text on page 1').selectOption({ label: 'Ready for editing' });
  await expect(page.getByLabel('Exact text run')).toHaveValue('Ready for editing');
  await page.getByRole('button', { name: 'Edit page text in Writer' }).click();
  const editor = page.getByRole('textbox', { name: 'Document content' });
  await expect(editor).toContainText('Ready for editing');
  await editor.fill('Edited in Writer');
  await expect(page.locator('.writer-save')).toHaveText('Saved');
  await page.reload();
  await expect(editor).toContainText('Edited in Writer');
});
import { Document, Paragraph, ImageRun, Packer, TextRun } from 'docx';
test('batch text and embedded picture changes survive in a single DOCX copy', async ({ page }) => {
  const data = await readFile('public/icon-192.png');
  const docx = await Packer.toBuffer(
    new Document({
      sections: [
        {
          children: [
            new Paragraph({
              children: [
                new TextRun('Nor'),
                new TextRun({ text: 'th', bold: true }),
                new ImageRun({ data, type: 'png', transformation: { width: 64, height: 64 } }),
              ],
            }),
          ],
        },
      ],
    }),
  );
  await open(page, 'poster.docx', docx);
  await page.getByText('Find and replace', { exact: true }).click();
  await page.getByLabel('Find in Office file').fill('North');
  await page.getByLabel('Match across formatting changes').check();
  await page.getByLabel('Whole words only').check();
  await page.getByLabel('Replace with').fill('East');
  await page.getByRole('button', { name: 'Preview changes' }).click();
  await page.getByRole('button', { name: 'Apply replacements (1)' }).click();
  await page.getByText('Find and replace', { exact: true }).click();
  await page.getByText('Replace pictures (0 changed)').click();
  await page.getByLabel('Embedded picture').selectOption({ index: 1 });
  await page.getByLabel('Choose PNG').setInputFiles('public/icon-512.png');
  await page.getByRole('button', { name: 'Use picture' }).click();
  const result = unzipSync(await save(page, 'DOCX'));
  const path = Object.keys(result).find((p) => p.startsWith('word/media/') && p.endsWith('.png'))!;
  expect(Buffer.from(result[path]).equals(await readFile('public/icon-512.png'))).toBe(true);
  expect(strFromU8(result['word/document.xml'])).toContain('East');
});
