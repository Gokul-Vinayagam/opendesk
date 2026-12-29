import { test, expect, type Page } from '@playwright/test';
import { readFile, mkdir } from 'node:fs/promises';
import { unzipSync, strFromU8 } from 'fflate';
import { PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
test.setTimeout(90000);
test.use({ actionTimeout: 15000 });
async function create(page: Page) {
  await page.goto('/writer/');
  await page.getByRole('button', { name: 'Blank document', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Document content' })).toBeVisible();
}
async function saved(page: Page) {
  await expect(page.locator('.writer-save')).toHaveText('Saved');
}
async function download(page: Page, name: string) {
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const wait = page.waitForEvent('download');
  await page.getByRole('button', { name, exact: true }).click();
  return readFile(await (await wait).path());
}
test('formatting, immediate navigation, reload, file manager and offline recovery', async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await create(page);
  const url = page.url();
  const editor = page.getByRole('textbox', { name: 'Document content' });
  await editor.fill('Writer persistence 12345');
  await editor.selectText();
  await page.getByRole('button', { name: 'Bold', exact: true }).click();
  await expect(editor.locator('strong')).toHaveText('Writer persistence 12345');
  await page.getByRole('link', { name: 'All files', exact: true }).last().click();
  if (await page.getByRole('button', { name: 'Save and leave' }).isVisible())
    await page.getByRole('button', { name: 'Save and leave' }).click();
  await page.getByRole('button', { name: /^Untitled document.opendoc/ }).click();
  await expect(editor).toContainText('Writer persistence 12345');
  await saved(page);
  await page.reload();
  await expect(editor.locator('strong')).toHaveText('Writer persistence 12345');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await editor.press('End');
  await editor.press('Enter');
  await editor.pressSequentially('Offline edit');
  await saved(page);
  await page.reload();
  await expect(editor).toContainText('Offline edit');
  await context.setOffline(false);
  await page.goto(url);
  await expect(editor).toContainText('Offline edit');
  expect(errors).toEqual([]);
});
test('tables, images, page setup and DOCX export-import preserve content', async ({ page }) => {
  await create(page);
  const editor = page.getByRole('textbox', { name: 'Document content' });
  await editor.fill('Round trip document');
  await page.getByRole('tab', { name: 'Insert', exact: true }).click();
  await editor.press('ControlOrMeta+End');
  await editor.press('Enter');
  await page.getByRole('button', { name: 'Table', exact: true }).click();
  await editor.locator('th').first().click();
  await page.keyboard.type('Invoice');
  await page.getByRole('button', { name: 'Add row', exact: true }).click();
  await expect(editor.locator('tr')).toHaveCount(4);
  await editor.press('ControlOrMeta+End');
  await editor.press('ArrowDown');
  const buffer = Buffer.from(
    await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 120;
      c.height = 80;
      const x = c.getContext('2d')!;
      x.fillStyle = '#315da8';
      x.fillRect(0, 0, 120, 80);
      return Array.from(Uint8Array.from(atob(c.toDataURL().split(',')[1]), (v) => v.charCodeAt(0)));
    }),
  );
  await page
    .getByLabel('Insert image', { exact: true })
    .setInputFiles({ name: 'blue.png', mimeType: 'image/png', buffer });
  await expect(editor.locator('img')).toHaveCount(1);
  await page.getByRole('tab', { name: 'Layout', exact: true }).click();
  await page.getByLabel('Header', { exact: true }).fill('OpenDesk header');
  await page.getByLabel('Orientation', { exact: true }).selectOption('landscape');
  await saved(page);
  const bytes = await download(page, 'DOCX');
  const zip = unzipSync(bytes);
  expect(strFromU8(zip['word/document.xml'])).toContain('Invoice');
  expect(Object.keys(zip).some((k) => k.startsWith('word/media/'))).toBeTruthy();
  expect(strFromU8(zip['word/header1.xml'])).toContain('OpenDesk header');
  await page.goto('/writer/');
  await page.getByLabel('Import Writer document').setInputFiles({
    name: 'roundtrip.docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: bytes,
  });
  await page.getByRole('button', { name: 'Create imported copy' }).click();
  await expect(editor).toContainText('Invoice');
  await expect(editor).toContainText('Round trip document');
  await expect(editor.locator('img')).toHaveCount(1);
  await expect(editor.locator('tr')).toHaveCount(4);
});
test('find replace, notes, templates, searchable PDF, print and plain exports', async ({
  page,
}) => {
  await create(page);
  const editor = page.getByRole('textbox', { name: 'Document content' });
  await editor.fill('Unique search phrase 67890');
  await page.getByRole('tab', { name: 'Review', exact: true }).click();
  await page.getByLabel('Find text', { exact: true }).fill('Unique');
  await page.getByLabel('Replace with', { exact: true }).fill('Corrected');
  await page.getByRole('button', { name: 'Replace all', exact: true }).click();
  await expect(editor).toContainText('Corrected search phrase 67890');
  await page.getByRole('tab', { name: 'Insert', exact: true }).click();
  await editor.press('ControlOrMeta+End');
  await page.getByRole('button', { name: 'Note', exact: true }).click();
  await page.getByLabel('Note text', { exact: true }).fill('Reference source');
  await page.getByRole('button', { name: 'Insert', exact: true }).click();
  await saved(page);
  const pdf = await download(page, 'PDF');
  const doc = await PDFDocument.load(pdf);
  expect(doc.getPageCount()).toBe(1);
  const streams = doc.context
    .enumerateIndirectObjects()
    .flatMap(([, object]) =>
      object instanceof PDFRawStream
        ? [new TextDecoder().decode(decodePDFRawStream(object).decode())]
        : [],
    )
    .join('\n');
  expect(streams).toContain('beginbfchar');
  expect(doc.getPages()[0].node.Resources()?.lookup(PDFName.of('XObject'))).toBeDefined();
  const raw = streams.toLowerCase();
  expect(raw).toContain('0043');
  const txt = await download(page, 'TXT');
  expect(txt.toString()).toContain('Corrected search phrase 67890');
  expect(txt.toString()).toContain('Reference source');
  const html = await download(page, 'HTML');
  expect(html.toString()).toContain('Reference source');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page
    .locator('.w-popover')
    .getByRole('button', { name: 'Print preview', exact: true })
    .click();
  await expect(page.getByRole('img', { name: 'Print page 1' })).toBeVisible();
  await page.getByLabel('Pages per sheet').selectOption('2');
  const [selected] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download selected PDF' }).click(),
  ]);
  const selection = await PDFDocument.load(await readFile(await selected.path()));
  expect(selection.getPageCount()).toBe(1);
  expect(selection.getPage(0).getWidth()).toBeCloseTo(doc.getPage(0).getHeight());
  expect(
    selection.context
      .enumerateIndirectObjects()
      .some(
        ([, v]) =>
          v instanceof PDFRawStream &&
          new TextDecoder().decode(decodePDFRawStream(v).decode()).includes('beginbfchar'),
      ),
  ).toBe(true);
  const pixels = await page
    .getByRole('img', { name: 'Print page 1' })
    .evaluate((img: HTMLImageElement) => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let dark = 0;
      for (let i = 0; i < data.length; i += 4)
        if (data[i] < 180 && data[i + 1] < 180 && data[i + 2] < 180) dark++;
      return dark;
    });
  expect(pixels).toBeGreaterThan(400);
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page
    .locator('.w-popover')
    .getByRole('button', { name: 'Save template', exact: true })
    .click();
  await expect(page.getByText('Saved to your custom templates.', { exact: true })).toBeVisible();
  await page.goto('/writer/');
  await page.getByLabel('Find a template').fill('Untitled');
  await page.getByRole('button', { name: /Untitled document Custom/ }).click();
  await expect(editor).toContainText('Corrected search phrase');
  await saved(page);
  await page.goto('/');
  await page.getByRole('button', { name: /^Untitled document.pdf/ }).click();
  await page.getByPlaceholder('Search this PDF').fill('67890');
  await expect(page.getByText('1 pages found')).toBeVisible();
});
test('import errors recover, HTML is sanitized, copies preserve original and layout fits', async ({
  page,
}, info) => {
  await page.goto('/writer/');
  await page.getByLabel('Import Writer document').setInputFiles({
    name: 'broken.docx',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('not zip'),
  });
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByLabel('Import Writer document').setInputFiles({
    name: 'safe.html',
    mimeType: 'text/html',
    buffer: Buffer.from(
      '<h1>Imported title</h1><p>Safe body<script>throw new Error("bad")</script></p><img src="https://example.com/track.png">',
    ),
  });
  await page.getByRole('button', { name: 'Create imported copy' }).click();
  await expect(page.getByRole('textbox', { name: 'Document content' })).toContainText('Safe body');
  const original = page.url();
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.locator('.w-popover').getByRole('button', { name: 'Save copy', exact: true }).click();
  await expect(page).not.toHaveURL(original);
  await page.getByLabel('Document name', { exact: true }).fill('Edited copy');
  await saved(page);
  await page.goto(original);
  await expect(page.getByLabel('Document name', { exact: true })).toHaveValue('safe imported');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await mkdir('docs/screenshots', { recursive: true });
  await page.screenshot({
    path: `docs/screenshots/writer-${info.project.name}.png`,
    fullPage: true,
  });
});
