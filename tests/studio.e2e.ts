import { test, expect, type Page } from '@playwright/test';
import { PDFDocument, PDFDict, PDFName, PDFRawStream, decodePDFRawStream, rgb } from 'pdf-lib';
import { readFile } from 'node:fs/promises';
import { inspect, run } from '@arshad-shah/qpdf-wasm';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
async function open(page: Page, fixture?: string) {
  await page.goto('/');
  const file = page.getByLabel('Choose files to open');
  if (fixture) await file.setInputFiles('fixtures/' + fixture);
  else {
    const doc = await PDFDocument.create();
    const p = doc.addPage([400, 600]);
    p.drawRectangle({ x: 60, y: 432, width: 140, height: 48, color: rgb(1, 0, 0) });
    p.drawText('SECRET', { x: 80, y: 450, size: 16 });
    doc.setTitle('PRIVATE');
    await file.setInputFiles({
      name: 'source.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(await doc.save()),
    });
  }
  await page.locator('.file-name').first().click();
  await expect(page.getByRole('img', { name: 'Page 1', exact: true })).toBeVisible();
}
async function download(page: Page, copy = true) {
  const pending = page.waitForEvent('download');
  await button(
    page,
    copy
      ? 'Download copy'
      : (await button(page, 'Mobile download').isVisible())
        ? 'Mobile download'
        : 'Download PDF',
  ).click();
  return readFile(await (await pending).path());
}
async function reopen(page: Page) {
  await button(page, 'Save copy').click();
  await expect(page.locator('.pdf-filename')).toContainText('-edited.pdf');
  await page.reload();
  await expect(page.getByRole('img', { name: 'Page 1', exact: true })).toBeVisible();
}
test('editable marks, visual signature and persistent flattened text', async ({ page }) => {
  await open(page);
  await button(page, 'Markup').click();
  for (const name of [
    'Highlight',
    'Underline',
    'Strikethrough',
    'Ellipse',
    'Rectangle',
    'Line',
    'Arrow',
    'Stamp',
  ]) {
    await button(page, name).click();
    await button(page, 'Delete mark').click();
  }
  await button(page, 'Comment').click();
  await page.getByLabel('Annotation text').fill('Reviewed');
  await page.getByLabel('Left', { exact: true }).press('ArrowRight');
  await page.getByLabel('Width', { exact: true }).press('ArrowLeft');
  await button(page, 'Sign').click();
  await page.getByLabel('Signature or initials').fill('AJ');
  await button(page, 'Place typed signature').click();
  await expect(button(page, 'Move image')).toBeVisible();
  await reopen(page);
  await page.getByPlaceholder('Search this PDF').fill('Reviewed');
  await expect(page.getByText('1 pages found')).toBeVisible();
  const doc = await PDFDocument.load(await download(page, false));
  expect(doc.getPage(0).node.Resources()?.lookup(PDFName.of('XObject'))?.toString()).toContain(
    'Image',
  );
  await page.goBack();
  await expect(page.locator('.pdf-filename')).toHaveText('source.pdf');
  await page.getByPlaceholder('Search this PDF').fill('Reviewed');
  await expect(page.getByText('0 pages found')).toBeVisible();
});
test('fill fields and reopen a saved copy', async ({ page }) => {
  await open(page, 'form-fields.pdf');
  await button(page, 'Forms').click();
  await page.getByLabel('sample_name').fill('Ada');
  await page.getByLabel('approved').check();
  await reopen(page);
  await button(page, 'Forms').click();
  await expect(page.getByLabel('sample_name')).toHaveValue('Ada');
  await expect(page.getByLabel('approved')).toBeChecked();
  const form = (await PDFDocument.load(await download(page, false))).getForm();
  expect(form.getTextField('sample_name').getText()).toBe('Ada');
  expect(form.getCheckBox('approved').isChecked()).toBe(true);
});
test('protect, verify permissions and open an unlocked copy', async ({ page }) => {
  await open(page);
  await button(page, 'Security').click();
  await page.getByLabel('Open password').fill('test-reader');
  await page.getByLabel('Owner password').fill('test-owner');
  await page.getByLabel('Allow copy').uncheck();
  await button(page, 'Save protected copy').click();
  const data = await download(page);
  expect((await inspect(data)).needsPassword).toBe(true);
  const info = await run(['--password=test-reader', '--show-encryption', 'protected.pdf'], {
    'protected.pdf': data,
  });
  expect(info.stdout).toMatch(/extract for any purpose: not allowed/i);
  await page.getByRole('link', { name: 'Open copy' }).click();
  await page.getByLabel('PDF password').fill('test-reader');
  await button(page, 'Open PDF').click();
  await button(page, 'Security').click();
  await button(page, 'Save unlocked copy').click();
  expect((await PDFDocument.load(await download(page))).getPageCount()).toBe(1);
});
test('lossless and image compression copies preserve page geometry', async ({ page }) => {
  await open(page, 'scanned-image-only.pdf');
  await button(page, 'Compress').click();
  for (const name of ['Lossless', 'Balanced images', 'Small images']) {
    await button(page, name).click();
    const pdf = await PDFDocument.load(await download(page));
    expect(pdf.getPage(0).getSize()).toEqual({ width: 500, height: 500 });
    await expect(page.getByText(/bytes.*→.*bytes/)).toBeVisible();
  }
});
test('sanitized output removes source objects, text and covered pixels', async ({ page }) => {
  await open(page);
  await button(page, 'Redact').click();
  await button(page, 'Mark area').click();
  await expect(button(page, 'Save copy')).toBeDisabled();
  await button(page, 'Save sanitized copy').click();
  const bytes = await download(page);
  const doc = await PDFDocument.load(bytes);
  expect(doc.getTitle()).toBeUndefined();
  const streams = doc.context
    .enumerateIndirectObjects()
    .map(([, v]) => v)
    .filter((v): v is PDFRawStream => v instanceof PDFRawStream);
  const images = streams.filter((v) => v.dict.get(PDFName.of('Subtype')) === PDFName.of('Image'));
  expect(images).toHaveLength(1);
  const pixels = decodePDFRawStream(images[0]).decode();
  expect(Array.from(pixels.slice(3 * (300 * 800 + 200), 3 * (300 * 800 + 200) + 3))).toEqual([
    0, 0, 0,
  ]);
  for (const stream of streams.filter((v) => !images.includes(v)))
    expect(Buffer.from(decodePDFRawStream(stream).decode()).toString('latin1')).not.toMatch(
      /BT|SECRET|Tj/,
    );
  await page.getByRole('link', { name: 'Open copy' }).click();
  await expect(page.locator('.pdf-filename')).toHaveText('source-sanitized.pdf');
  await page.getByPlaceholder('Search this PDF').fill('SECRET');
  await expect(page.getByText('0 pages found')).toBeVisible();
});
test('direct text replacement reopens as searchable content', async ({ page }) => {
  await open(page);
  await button(page, 'Edit').click();
  await page.getByLabel('Exact text run').fill('SECRET');
  await page.getByLabel('New text').fill('PUBLIC');
  await button(page, 'Check replacements').click();
  await expect(page.getByText(/1 match across 1 of 1/)).toBeVisible();
  await button(page, 'Save text replacement').click();
  await page.getByRole('link', { name: 'Open copy' }).click();
  await expect(page.locator('.pdf-filename')).toHaveText('source-replaced.pdf');
  await page.getByPlaceholder('Search this PDF').fill('PUBLIC');
  await expect(page.getByText('1 pages found')).toBeVisible();
});
test('draw and import signatures, add freehand ink and preserve a signed copy', async ({
  page,
}) => {
  await open(page, 'rotated.pdf');
  async function draw(selector: string) {
    const element = page.locator(selector).first();
    await element.scrollIntoViewIfNeeded();
    const box = await element.boundingBox();
    if (!box) throw Error('No drawing surface');
    const x = box.x + box.width * 0.25,
      y = box.y + box.height * 0.5;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 42, y + 10, { steps: 6 });
    await page.mouse.up();
  }
  await button(page, 'Sign').click();
  await draw('.signature-pad');
  await button(page, 'Place drawing').click();
  await expect(button(page, 'Move image')).toHaveCount(1);
  await button(page, 'Sign').click();
  await page.getByLabel('Import signature').setInputFiles('public/icon-192.png');
  await expect(button(page, 'Move image')).toHaveCount(2);
  await button(page, 'Freehand').click();
  await draw('.ink-layer');
  await expect(button(page, 'Move ink')).toHaveCount(1);
  await button(page, 'All files').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click();
  await reopen(page);
  const doc = await PDFDocument.load(await download(page, false));
  expect(doc.getPage(0).getRotation().angle).toBe(90);
  expect(
    doc.getPage(0).node.Resources()?.lookup(PDFName.of('XObject'))?.toString().match(/Image/g),
  ).toHaveLength(2);
});
test('direct image editing preserves the frame and replaces its bitmap', async ({ page }) => {
  const doc = await PDFDocument.create();
  const old = await doc.embedPng(await readFile('public/icon-192.png'));
  doc.addPage([500, 500]).drawImage(old, { x: 40, y: 30, width: 64, height: 80 });
  await page.goto('/');
  await page.getByLabel('Choose files to open').setInputFiles({
    name: 'image.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await doc.save()),
  });
  await page.locator('.file-name').first().click();
  await button(page, 'Edit').click();
  await page.getByLabel('Replace single image in copy').setInputFiles('public/icon-512.png');
  const changed = await PDFDocument.load(await download(page));
  const resources = changed.getPage(0).node.Resources()?.lookup(PDFName.of('XObject'));
  if (!(resources instanceof PDFDict)) throw Error('Expected a PDF image dictionary');
  const obj = changed.context.lookup(resources.values()[0]);
  expect(obj).toBeInstanceOf(PDFRawStream);
  if (obj instanceof PDFRawStream)
    expect(obj.dict.get(PDFName.of('Width'))?.toString()).toBe('512');
});
