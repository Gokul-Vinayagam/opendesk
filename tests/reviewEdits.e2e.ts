import { test, expect } from '@playwright/test';
import { PDFDocument, PDFName, StandardFonts } from 'pdf-lib';

test('preview one author’s edit, reject a stale undo and sync the reviewed undo across tabs', async ({
  page,
  context,
}) => {
  const peer = await context.newPage();
  for (const [name, p] of [
    ['Mira', page],
    ['Jay', peer],
  ] as const) {
    await p.goto('/?tools=draft');
    await p.getByLabel('Display name').fill(name);
    await p.getByRole('button', { name: 'Open shared draft' }).click();
    await expect(p.getByLabel('Shared text')).toBeEnabled();
  }
  const text = page.getByLabel('Shared text'),
    other = peer.getByLabel('Shared text');
  await text.fill('Red bus');
  await expect(other).toHaveValue('Red bus');
  await other.fill('Blue bus');
  await expect(text).toHaveValue('Blue bus');
  await page.getByText('Draft history', { exact: true }).click();
  await page.getByLabel('Filter by author').fill('Jay');
  const preview = page.getByRole('button', { name: 'Preview edit', exact: true });
  await preview.click();
  const undo = page.getByRole('button', { name: 'Undo this edit' });
  await expect(undo).toBeEnabled();
  await text.fill('Blue bus at noon');
  await expect(other).toHaveValue('Blue bus at noon');
  await expect(undo).toHaveCount(0);
  await preview.click();
  await expect(page.getByRole('textbox', { name: 'Draft after undo' })).toHaveValue(
    'Red bus at noon',
  );
  await page.getByRole('button', { name: 'Save version as a copy' }).click();
  await expect(page.getByRole('link', { name: 'Open in Writer' })).toBeVisible();
  await expect(text).toHaveValue('Blue bus at noon');
  await undo.click();
  await expect(other).toHaveValue('Red bus at noon');
  await peer.close();
  await page.reload();
  await page.getByRole('button', { name: 'Open shared draft' }).click();
  await expect(text).toHaveValue('Red bus at noon');
});

test('check one repeated phrase on a compact PDF page and find both words in its copy', async ({
  page,
}) => {
  const d = await PDFDocument.create(),
    font = await d.embedFont(StandardFonts.Helvetica),
    p = d.addPage([400, 600]);
  p.node.setFontDictionary(PDFName.of('Text'), font.ref);
  p.node.set(
    PDFName.of('Contents'),
    d.context.register(d.context.flateStream('BT /Text 14 Tf 60 400 Td (West West)Tj ET')),
  );
  await page.goto('/');
  await page.getByLabel('Choose files to open').setInputFiles({
    name: 'Heading.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await d.save()),
  });
  await page.locator('.file-name').first().click();
  await expect(page.getByRole('img', { name: 'Page 1', exact: true })).toBeVisible();
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Edit').click();
  await page.getByLabel('Exact text run').fill('West');
  await page.getByLabel('New text').fill('East');
  await page.getByLabel('Match within longer text runs').check();
  await page.getByLabel('Match number', { exact: true }).fill('2');
  await button('Check replacements').click();
  await expect(page.getByText(/West 【West → East】.*Match 2 of 2/)).toBeVisible();
  await button('Save text replacement').click();
  await page.getByRole('link', { name: 'Open copy' }).click();
  await expect(page.locator('.pdf-filename')).toHaveText('Heading-replaced.pdf');
  await page.getByPlaceholder('Search this PDF').fill('West East');
  await expect(page.getByText('1 pages found')).toBeVisible();
});
