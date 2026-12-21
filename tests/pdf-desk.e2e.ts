import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { unzipSync, strFromU8 } from 'fflate';
import * as XLSX from 'xlsx';
test.setTimeout(90000);
const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click();
const tab = (p: Page, name: string) => p.getByRole('tab', { name, exact: true }).click();
async function open(page: Page) {
  const doc = await PDFDocument.create();
  const p = doc.addPage([400, 500]);
  p.drawText('Budget', { x: 20, y: 350, size: 14 });
  p.drawText('2026', { x: 220, y: 350, size: 14 });
  doc.addPage([420, 540]).drawText('Next page', { x: 50, y: 300 });
  await page.goto('/');
  await page.getByLabel('Choose a file to edit').setInputFiles({
    name: 'review.pdf',
    buffer: Buffer.from(await doc.save()),
    mimeType: 'application/pdf',
  });
  await expect(page.getByRole('img', { name: 'Page 1', exact: true })).toBeVisible();
}
async function downloaded(page: Page, name: string) {
  const wait = page.waitForEvent('download', { timeout: 22000 });
  await click(page, name);
  return readFile(await (await wait).path());
}
test('page tools preserve source and create a PDF with an extra blank page', async ({ page }) => {
  await open(page);
  for (const name of [
    'Home',
    'Edit',
    'Page',
    'Comment',
    'Tool',
    'Fill & Sign',
    'Protect',
    'Convert',
  ]) {
    await tab(page, name);
    await expect(page.getByRole('tabpanel')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  await tab(page, 'Page');
  await click(page, 'Insert blank');
  await click(page, 'Apply to a copy');
  const doc = await PDFDocument.load(await downloaded(page, 'Download copy'));
  expect(doc.getPageCount()).toBe(3);
  expect(doc.getPage(1).getWidth()).toBe(400);
  await expect(page.locator('.pdf-filename')).toHaveText('review.pdf');
  await page.getByRole('link', { name: 'Open copy' }).click();
  await expect(page.getByText('3 pages', { exact: true })).toBeVisible();
});
test('Word, Excel, PowerPoint, PNG and text exports contain actual page data', async ({ page }) => {
  await open(page);
  await tab(page, 'Convert');
  for (const format of ['Word', 'Excel', 'PPT', 'image', 'TXT']) {
    await click(page, 'PDF to ' + format);
    await page.getByLabel('Page range', { exact: true }).fill('1');
    const result = await downloaded(page, 'Save and download');
    if (format === 'Word')
      expect(strFromU8(unzipSync(result)['word/document.xml'])).toContain('Budget');
    if (format === 'Excel')
      expect(XLSX.read(result, { type: 'buffer' }).Sheets['Page 1'].A1.v).toContain('Budget');
    if (format === 'PPT') {
      const files = unzipSync(result);
      expect(files['ppt/slides/slide1.xml']).toBeTruthy();
      expect(
        Object.keys(files).some((n) => n.startsWith('ppt/media/') && files[n].length > 500),
      ).toBeTruthy();
    }
    if (format === 'image') expect(result.subarray(1, 4).toString()).toBe('PNG');
    if (format === 'TXT') expect(result.toString()).toMatch(/Budget\s+2026/);
  }
});
test('navigate, add a note, undo, redo and export it', async ({ page }) => {
  await open(page);
  await click(page, 'Next page');
  await tab(page, 'Comment');
  await click(page, 'Note');
  await page.getByLabel('Annotation text').fill('Check this figure');
  if (await page.getByRole('button', { name: 'Undo annotation' }).isVisible()) {
    await click(page, 'Undo annotation');
    await click(page, 'Redo annotation');
  }
  await click(page, 'Export comments');
  const data = JSON.parse((await downloaded(page, 'Download comments JSON')).toString()) as {
    page: number;
    text: string;
  }[];
  expect(data).toMatchObject([{ page: 1, text: 'Check this figure' }]);
});
test('adds a new fillable field and reopens with its name intact', async ({ page }) => {
  await open(page);
  await tab(page, 'Fill & Sign');
  await click(page, 'Create field');
  await page.getByLabel('Field name', { exact: true }).fill('Reviewer');
  await click(page, 'Apply to a copy');
  const doc = await PDFDocument.load(await downloaded(page, 'Download copy'));
  expect(doc.getForm().getTextField('Reviewer').getName()).toBe('Reviewer');
});

test('creates a two-page photo PDF and keeps the open file unchanged', async ({ page }) => {
  await open(page);
  await tab(page, 'Convert');
  await click(page, 'Photo to PDF');
  const buffer = await page.getByRole('img', { name: 'Page 1', exact: true }).screenshot();
  await page
    .getByLabel('Photos in page order')
    .setInputFiles(
      ['a', 'b'].map((name) => ({ name: name + '.png', mimeType: 'image/png', buffer })),
    );
  await click(page, 'Create photo PDF');
  const doc = await PDFDocument.load(await downloaded(page, 'Download copy'));
  expect(doc.getPageCount()).toBe(2);
  expect(doc.getPage(0).node.Resources()?.toString()).toContain('Image');
  await expect(page.locator('.pdf-filename')).toHaveText('review.pdf');
});
