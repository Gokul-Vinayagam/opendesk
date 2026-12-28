import { test, expect } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';

test('open, search, edit pages, save and reopen a PDF', async ({ page }) => {
  const pdfDocument = await PDFDocument.create();
  const font = await pdfDocument.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < 3; i++)
    pdfDocument
      .addPage([400, 600])
      .drawText(i === 0 ? 'Needle in a page' : `Page ${i + 1}`, { x: 30, y: 500, font });
  const bytes = await pdfDocument.save();
  await page.goto('/');
  await page
    .getByLabel('Choose files to open')
    .setInputFiles({ name: 'sample.pdf', mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
  await page.locator('.file-name').filter({ hasText: 'sample.pdf' }).click();
  await expect(page.getByText('3 pages')).toBeVisible();
  await page.screenshot({
    path: `docs/screenshots/pdf-${test.info().project.name}.png`,
    fullPage: true,
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.getByPlaceholder('Search this PDF').fill('Needle');
  await expect(page.getByText('1 pages found')).toBeVisible();
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await expect(page.getByText('125%')).toBeVisible();
  await page.getByRole('button', { name: 'Go to page 2' }).click();
  if (await page.getByRole('button', { name: 'More PDF actions' }).isVisible())
    await page.getByRole('button', { name: 'More PDF actions' }).click();
  await page.getByRole('button', { name: 'Move left' }).click();
  if (await page.getByRole('button', { name: 'Mobile rotate' }).isVisible())
    await page.getByRole('button', { name: 'Mobile rotate' }).click();
  else await page.getByRole('button', { name: 'Rotate' }).click();
  await page.getByRole('button', { name: 'Go to page 3' }).click();
  if (await page.getByRole('button', { name: 'More PDF actions' }).isVisible())
    await page.getByRole('button', { name: 'More PDF actions' }).click();
  await page.getByRole('button', { name: 'Delete page' }).click();
  await expect(page.getByText('2 pages')).toBeVisible();
  await page.getByRole('button', { name: 'Save copy' }).click();
  await expect(page.getByText('sample-edited.pdf')).toBeVisible();
  await expect(page.getByText('2 pages')).toBeVisible();
  await page.reload();
  await expect(page.getByText('sample-edited.pdf')).toBeVisible();
  await expect(page.getByText('2 pages')).toBeVisible();
  const downloaded = page.waitForEvent('download');
  if (await page.getByRole('button', { name: 'Mobile download' }).isVisible())
    await page.getByRole('button', { name: 'Mobile download' }).click();
  else await page.getByRole('button', { name: 'Download PDF', exact: true }).click();
  const result = await downloaded;
  const saved = await (await import('node:fs/promises')).readFile(await result.path());
  const reopened = await PDFDocument.load(saved);
  expect(reopened.getPageCount()).toBe(2);
  expect(reopened.getPage(0).getRotation().angle).toBe(90);
  expect(result.suggestedFilename()).toBe('sample-edited.pdf');
});

test('merge then split PDFs with downloadable valid outputs', async ({ page }) => {
  const a = await PDFDocument.create();
  a.addPage([400, 600]);
  const b = await PDFDocument.create();
  b.addPage([500, 600]);
  const first = await a.save();
  const second = await b.save();
  await page.goto('/');
  await page
    .getByLabel('Choose files to open')
    .setInputFiles({ name: 'first.pdf', mimeType: 'application/pdf', buffer: Buffer.from(first) });
  await page.locator('.file-name').filter({ hasText: 'first.pdf' }).click();
  await page.getByLabel('Choose PDF to merge').setInputFiles({
    name: 'second.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(second),
  });
  await page.getByRole('button', { name: 'Merge 1 PDFs' }).click();
  await expect(page.getByText('2 pages')).toBeVisible();
  const downloads: string[] = [];
  page.on('download', (item) => downloads.push(item.suggestedFilename()));
  if (await page.getByRole('button', { name: 'More PDF actions' }).isVisible())
    await page.getByRole('button', { name: 'More PDF actions' }).click();
  await page.getByRole('button', { name: 'Split after page 1' }).click();
  await page.getByRole('button', { name: 'Split PDF', exact: true }).click();
  await expect.poll(() => downloads.length).toBe(2);
  expect(downloads.sort()).toEqual(['first-part-1.pdf', 'first-part-2.pdf']);
});

test('warns before leaving a rotated PDF and can overwrite and undo', async ({ page }) => {
  const document = await PDFDocument.create();
  document.addPage([400, 600]);
  const bytes = await document.save();
  await page.goto('/');
  await page.getByLabel('Choose files to open').setInputFiles({
    name: 'changes.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(bytes),
  });
  await page.locator('.file-name').filter({ hasText: 'changes.pdf' }).click();
  await expect(page.getByText('1 page', { exact: true })).toBeVisible();
  if (await page.getByRole('button', { name: 'Mobile rotate' }).isVisible())
    await page.getByRole('button', { name: 'Mobile rotate' }).click();
  else await page.getByRole('button', { name: 'Rotate', exact: true }).click();
  await expect(page.getByText('Unsaved changes')).toBeVisible();
  await page.getByRole('button', { name: 'All files' }).click();
  await expect(page.getByRole('alertdialog', { name: 'Unsaved changes' })).toBeVisible();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Save original' }).click();
  await expect(page.getByRole('button', { name: 'Undo last save' })).toBeVisible();
  await page.getByRole('button', { name: 'Undo last save' }).click();
  await expect(page.getByRole('button', { name: 'Undo last save' })).toHaveCount(0);
});

test('orders multiple PDFs before merge and extracts checked pages', async ({ page }) => {
  const first = await PDFDocument.create();
  first.addPage([400, 600]);
  const second = await PDFDocument.create();
  second.addPage([500, 600]);
  const third = await PDFDocument.create();
  third.addPage([600, 600]);
  await page.goto('/');
  await page.getByLabel('Choose files to open').setInputFiles({
    name: 'base.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await first.save()),
  });
  await page.locator('.file-name').filter({ hasText: 'base.pdf' }).click();
  await expect(page.getByText('1 page', { exact: true })).toBeVisible();
  await page.getByLabel('Choose PDF to merge').setInputFiles([
    { name: 'second.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await second.save()) },
    { name: 'third.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await third.save()) },
  ]);
  await page.getByRole('button', { name: 'Move third.pdf up' }).click();
  await expect(page.locator('.pdf-merge-row').first()).toContainText('third.pdf');
  await page.getByRole('button', { name: 'Merge 2 PDFs' }).click();
  await expect(page.getByText('3 pages')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Select page 2' }).check();
  await page.getByRole('checkbox', { name: 'Select page 3' }).check();
  if (await page.getByRole('button', { name: 'More PDF actions' }).isVisible())
    await page.getByRole('button', { name: 'More PDF actions' }).click();
  await page.getByRole('button', { name: 'Split after page 1' }).click();
  await page.getByLabel('Split mode').selectOption('extract');
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Split PDF', exact: true }).click();
  const result = await downloaded;
  expect(result.suggestedFilename()).toBe('base-part-1.pdf');
  const bytes = await (await import('node:fs/promises')).readFile(await result.path());
  const extracted = await PDFDocument.load(bytes);
  expect(extracted.getPageCount()).toBe(2);
  expect(extracted.getPage(0).getWidth()).toBe(600);
  expect(extracted.getPage(1).getWidth()).toBe(500);
});

test('page canvas follows the PDF container on resize', async ({ page }) => {
  const pdfDocument = await PDFDocument.create();
  pdfDocument.addPage([400, 600]);
  await page.goto('/');
  await page.getByLabel('Choose files to open').setInputFiles({
    name: 'width.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await pdfDocument.save()),
  });
  await page.locator('.file-name').filter({ hasText: 'width.pdf' }).click();
  await expect(page.getByText('1 page', { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 420, height: 820 });
  await expect
    .poll(() =>
      page
        .locator('.pdf-page:not(.thumbnail)')
        .first()
        .evaluate((node) => node.getBoundingClientRect().width),
    )
    .toBeLessThan(300);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});
