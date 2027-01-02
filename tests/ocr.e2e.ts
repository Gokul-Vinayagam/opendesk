import { test, expect, type Page } from '@playwright/test';
import { unzipSync, strFromU8 } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import { readFile } from 'node:fs/promises';
test.setTimeout(180_000);
test.use({ actionTimeout: 15000 });
async function image(page: Page) {
  return Buffer.from(
    await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 1400;
      canvas.height = 400;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, 1400, 400);
      ctx.fillStyle = 'black';
      ctx.font = '48px Arial';
      [
        'OPENDESK LOCAL RECOGNITION',
        'Invoice number 12345',
        'Printed text stays on this device.',
      ].forEach((line, i) => ctx.fillText(line, 60, 100 + i * 90));
      return Array.from(
        Uint8Array.from(atob(canvas.toDataURL().split(',')[1]), (c) => c.charCodeAt(0)),
      );
    }),
  );
}
async function open(page: Page) {
  await page.goto('/ocr/');
  await expect(page.getByRole('heading', { name: 'OCR Studio', exact: true })).toBeVisible();
}
async function recognize(page: Page) {
  await page.getByRole('button', { name: /Recognize selected/ }).click();
  await expect(page.getByText('Recognition complete.', { exact: false })).toBeVisible({
    timeout: 120_000,
  });
  await expect(page.getByLabel('Project save status')).toHaveText('Saved');
}
async function exported(page: Page, format: string) {
  await page.getByLabel('Export format').selectOption(format);
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export copy', exact: true }).click();
  const download = await pending;
  await expect(page.getByText('Export saved as a new file', { exact: false })).toBeVisible();
  return readFile(await download.path());
}
test('real OCR, corrections, multilingual searchable PDF and all exports persist', async ({
  page,
}) => {
  await open(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const requests: string[] = [];
  page.on('request', (request) => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith('http://127.0.0.1:4173/'))
      requests.push(request.url());
  });
  await page
    .getByLabel('Import OCR scans')
    .setInputFiles({ name: 'invoice.png', mimeType: 'image/png', buffer: await image(page) });
  await expect(page.getByRole('button', { name: 'Preview OCR page 1', exact: true })).toBeVisible();
  await recognize(page);
  const text = page.getByLabel('Recognized text page 1');
  await expect(text).toHaveValue(/Invoice number 12345/i);
  const review = page.getByText('Review uncertain lines', { exact: true });
  await review.click();
  await page.getByLabel('Review all confidence levels').check();
  await page.getByRole('button', { name: 'Show scan', exact: true }).first().click();
  const crop = page.getByRole('img', { name: /Processed scan · Page 1 · Line/ });
  await expect(crop).toBeVisible();
  await expect
    .poll(() =>
      crop.evaluate(
        (el) => (el as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, 1, 1).data[3],
      ),
    )
    .toBe(255);
  const zoom = page.getByLabel('Enlarge scan line');
  await zoom.check();
  expect(
    await page.locator('.ocr-line-review').evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
  await zoom.uncheck();
  await page.getByRole('button', { name: 'Mark as verified' }).first().click();
  await expect(page.getByLabel('Project save status')).toHaveText('Saved');
  await page.getByLabel('Show verified lines').check();
  await expect(page.getByRole('button', { name: 'Reopen line' })).toHaveCount(1);
  await page.getByRole('button', { name: 'Reopen line' }).click();
  await expect(page.getByRole('button', { name: 'Reopen line' })).toHaveCount(0);
  await review.click();
  await page.getByText('Handwriting review · experimental', { exact: true }).click();
  await page.getByLabel('Handwriting line').selectOption('0');
  await page.getByRole('button', { name: 'Teach sample' }).click();
  await expect(page.getByText('1 of 100 examples saved in this project.')).toBeVisible();
  await page.getByText('Handwriting review · experimental', { exact: true }).click();
  await page.getByText('Extract table to Sheets', { exact: true }).click();
  await page.getByRole('button', { name: 'Detect columns' }).click();
  await expect(page.getByLabel('Review table · use tabs between cells')).toHaveValue(/12345/);
  await page.getByRole('button', { name: 'Save as workbook' }).click();
  await expect(page.getByRole('link', { name: 'Open in Sheets', exact: true })).toBeVisible();
  await page.getByText('Extract table to Sheets', { exact: true }).click();
  await text.fill('Corrected invoice 54321\nதமிழ் हिंदी Ω 🧾');
  await expect(page.getByLabel('Project save status')).toHaveText('Saved');
  const url = page.url();
  await page.reload();
  await expect(text).toHaveValue(/54321/);
  expect(page.url()).toBe(url);
  expect((await exported(page, 'txt')).toString()).toContain('தமிழ் हिंदी Ω 🧾');
  const json = JSON.parse((await exported(page, 'json')).toString()) as {
    pages: { lines: { text: string; original: string; box: object }[] }[];
  };
  expect(json.pages[0].lines[0].text).toContain('54321');
  expect(json.pages[0].lines[0].original).toContain('OPENDESK');
  expect(json.pages[0].lines[0].box).toBeTruthy();
  const docx = unzipSync(await exported(page, 'docx'));
  expect(strFromU8(docx['word/document.xml'])).toContain('Corrected invoice 54321');
  expect(strFromU8(docx['word/document.xml'])).toContain('தமிழ் हिंदी Ω 🧾');
  const pdf = await exported(page, 'pdf');
  expect((await PDFDocument.load(pdf)).getPageCount()).toBe(1);
  await page.getByRole('link', { name: 'Back to files', exact: true }).click();
  await page.locator('.file-name').filter({ hasText: '-ocr.pdf' }).click();
  await expect(page.getByRole('img', { name: 'Page 1', exact: true })).toBeVisible();
  await page.getByPlaceholder('Search this PDF').fill('54321');
  await expect(page.getByText('1 pages found')).toBeVisible();
  await page.getByPlaceholder('Search this PDF').fill('தமிழ்');
  await expect(page.getByText('1 pages found')).toBeVisible();
  await page.goto(url);
  await expect(text).toHaveValue(/54321/);
  expect(errors).toEqual([]);
  expect(requests).toEqual([]);
  await page.screenshot({
    path: `docs/screenshots/ocr-${test.info().project.name}.png`,
    fullPage: true,
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});
test('scanned PDF batches, page selection, preprocessing and error recovery', async ({ page }) => {
  await open(page);
  const png = await image(page);
  const doc = await PDFDocument.create();
  const embedded = await doc.embedPng(png);
  for (let i = 0; i < 2; i++) {
    const p = doc.addPage([700, 200]);
    p.drawImage(embedded, { x: 0, y: 0, width: 700, height: 200 });
  }
  await page.getByLabel('Import OCR scans').setInputFiles([
    { name: 'scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) },
    { name: 'broken.pdf', mimeType: 'application/pdf', buffer: Buffer.from('invalid') },
  ]);
  await expect(page.getByText('Cannot import this PDF.', { exact: false })).toBeVisible();
  await expect(page.getByText('2 pages · 2 selected')).toBeVisible();
  await page.getByText('Languages and processing', { exact: true }).click();
  await page.getByLabel('Rotation', { exact: true }).selectOption('90');
  await expect(page.getByAltText('scan.pdf, page 1 preview')).toBeVisible();
  await expect
    .poll(() =>
      page
        .getByAltText('scan.pdf, page 1 preview')
        .evaluate((image) => (image as HTMLImageElement).naturalWidth),
    )
    .toBe(400);
  await page.getByLabel('Denoise (median filter)').check();
  await page.getByRole('button', { name: 'Apply to all selected pages' }).click();
  await page.getByLabel('Rotation', { exact: true }).selectOption('0');
  await page.getByRole('button', { name: 'Apply to all selected pages' }).click();
  await page.getByLabel('Select OCR page 2', { exact: true }).uncheck();
  await recognize(page);
  await expect(page.getByLabel('Recognized text page 1')).toHaveValue(/12345/);
  await page.getByRole('button', { name: 'Select unfinished', exact: true }).click();
  await recognize(page);
  await page.getByLabel('Select all pages', { exact: true }).check();
  await page.getByLabel('All pages', { exact: true }).check();
  await expect(page.getByLabel('Recognized text page 2')).toHaveValue(/12345/);
  expect((await PDFDocument.load(await exported(page, 'pdf'))).getPageCount()).toBe(2);
});
test('language selection, cancellation, recovery and offline recognition', async ({
  page,
  context,
}) => {
  await open(page);
  await page
    .getByLabel('Import OCR scans')
    .setInputFiles({ name: 'offline.png', mimeType: 'image/png', buffer: await image(page) });
  await page.getByText('Languages and processing', { exact: true }).click();
  await page.getByLabel('English', { exact: true }).uncheck();
  await expect(page.getByRole('button', { name: /Recognize selected/ })).toBeDisabled();
  await page.getByLabel('English', { exact: true }).check();
  await page.getByLabel('Tamil', { exact: true }).check();
  await page.getByRole('button', { name: /Recognize selected/ }).click();
  await page.getByRole('button', { name: 'Cancel processing', exact: true }).click();
  await expect(page.getByText('Cancelled. Completed pages', { exact: false })).toBeVisible();
  await page.getByLabel('Hindi', { exact: true }).check();
  await recognize(page);
  await page.getByLabel('Tamil', { exact: true }).uncheck();
  await page.getByLabel('Hindi', { exact: true }).uncheck();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    // Simulate an online startup served by the HTTP cache, without a CacheStorage entry.
    const cache = await caches.open('opendesk-ocr-v1');
    await cache.delete(new URL('/ocr-assets/worker.min.js', location.origin).href);
  });
  await page.getByRole('button', { name: 'Prepare offline languages', exact: true }).click();
  await expect(
    page.getByText('Selected language models are available locally.', { exact: false }),
  ).toBeVisible({ timeout: 120_000 });
  expect(
    await page.evaluate(async () => {
      const cache = await caches.open('opendesk-ocr-v1');
      const worker = await cache.match(new URL('/ocr-assets/worker.min.js', location.origin).href);
      return worker?.ok && (await worker.text()).length > 1000;
    }),
  ).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByLabel('Recognized text page 1')).toHaveValue(/12345/);
  await recognize(page);
  expect((await exported(page, 'txt')).toString()).toContain('12345');
  await context.setOffline(false);
});

test('unknown OCR projects show a friendly local not-found state', async ({ page }) => {
  await page.goto('/ocr/?id=missing-project');
  await expect(page.getByRole('alert')).toContainText('OCR project not found on this device.');
  await page.getByRole('link', { name: 'Back to files', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Make room for ideas.' })).toBeVisible();
});
