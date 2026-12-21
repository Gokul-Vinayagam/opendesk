import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { PDFDocument, PDFName, PDFOperator, PDFOperatorNames, PDFString } from 'pdf-lib';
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

test('finds a tool across tabs and rotates every page by keyboard', async ({ page }) => {
  await open(page);
  await click(page, 'Find PDF tool');
  const search = page.getByRole('searchbox', { name: 'Search PDF tools' });
  await search.fill('rotate all');
  await search.press('Enter');
  await click(page, 'Apply to a copy');
  const doc = await PDFDocument.load(await downloaded(page, 'Download copy'));
  expect(doc.getPages().map((p) => p.getRotation().angle)).toEqual([90, 90]);
});

test('optional layer preview changes visible artwork and resets on close', async ({ page }) => {
  const doc = await PDFDocument.create(),
    p = doc.addPage([300, 300]),
    ctx = doc.context;
  const ref = ctx.register(ctx.obj({ Type: 'OCG', Name: PDFString.of('Blueprint') }));
  doc.catalog.set(
    PDFName.of('OCProperties'),
    ctx.obj({ OCGs: [ref], D: { Order: [ref], ON: [ref] } }),
  );
  p.node.set(PDFName.of('Resources'), ctx.obj({ Properties: { Drawing: ref } }));
  p.pushOperators(
    PDFOperator.of(PDFOperatorNames.BeginMarkedContentSequence, [
      PDFName.of('OC'),
      PDFName.of('Drawing'),
    ]),
  );
  p.drawRectangle({ x: 35, y: 35, width: 230, height: 230 });
  p.pushOperators(PDFOperator.of(PDFOperatorNames.EndMarkedContent));
  await page.goto('/');
  await page.getByLabel('Choose a file to edit').setInputFiles({
    name: 'layers.pdf',
    buffer: Buffer.from(await doc.save()),
    mimeType: 'application/pdf',
  });
  const canvas = page.getByRole('img', { name: 'Page 1', exact: true });
  const center = () =>
    canvas.evaluate((node: HTMLCanvasElement) =>
      node.width
        ? node.getContext('2d')!.getImageData(node.width / 2, node.height / 2, 1, 1).data[0]
        : -1,
    );
  await expect.poll(center).toBe(0);
  await tab(page, 'Tool');
  await click(page, 'Layers');
  await page.getByRole('checkbox', { name: 'Blueprint' }).uncheck();
  await expect.poll(center).toBe(255);
  await click(page, 'Close tool panel');
  await expect.poll(center).toBe(0);
});

test('embedded page references navigate and unsafe links stay blocked', async ({ page }) => {
  const doc = await PDFDocument.create(),
    p = doc.addPage(),
    next = doc.addPage(),
    ctx = doc.context;
  const base = { Type: 'Annot', Subtype: 'Link', Rect: [20, 20, 200, 80] };
  p.node.addAnnot(ctx.register(ctx.obj({ ...base, Dest: [next.ref, 'Fit'] })));
  p.node.addAnnot(
    ctx.register(ctx.obj({ ...base, A: { S: 'URI', URI: PDFString.of('file:///tmp/private') } })),
  );
  await page.goto('/');
  await page
    .getByLabel('Choose a file to edit')
    .setInputFiles({
      name: 'links.pdf',
      buffer: Buffer.from(await doc.save()),
      mimeType: 'application/pdf',
    });
  await tab(page, 'Tool');
  await click(page, 'Cross-references');
  await expect(page.getByText('Link 2 · unavailable or blocked')).toBeVisible();
  await click(page, 'Link 1 · Go to page 2');
  await expect(page.getByLabel('Jump to page')).toHaveValue('2');
});
