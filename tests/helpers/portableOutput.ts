import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
export function portableOutputTests() {
  test('Slide size controls PNG and PDF dimensions', async ({ page, baseURL }) => {
    test.setTimeout(80000);
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await page.goto(new URL('./slides/', baseURL).href);
    await button('New presentation').click();
    await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
    await button('Add text').click();
    await page.getByRole('textbox', { name: 'Object text', exact: true }).fill('Product review');
    await page.getByRole('tab', { name: 'Design', exact: true }).click();
    await button('Slide size').click();
    await page.getByLabel('Slide proportions').selectOption({ label: 'Square' });
    await page.getByLabel('Width in inches').fill('8');
    await button('Apply size').click();
    await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
    await button('Present').click();
    const frame = page
      .getByRole('dialog', { name: 'Presentation', exact: true })
      .locator('.slide-present-page');
    await expect(frame).toBeVisible();
    await expect
      .poll(async () => frame.evaluate((el) => Math.abs(el.clientWidth - el.clientHeight)))
      .toBeLessThanOrEqual(1);
    await button('Exit presentation').click();
    await page.getByRole('tab', { name: 'Export', exact: true }).click();
    async function output(label: string) {
      const waiting = page.waitForEvent('download');
      await button(label).click();
      return readFile(await (await waiting).path());
    }
    const png = await output('Export slide PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([768, 768]);
    const pdf = await PDFDocument.load(await output('Export PDF'));
    expect(pdf.getPage(0).getSize()).toEqual({ width: 576, height: 576 });
    await button('Export movie').click();
    await page.getByLabel('Movie format').selectOption('gif');
    const gif = await output('Create GIF');
    expect([gif.readUInt16LE(6), gif.readUInt16LE(8)]).toEqual([360, 360]);
  });
  test('Correct a filtered shared table with a replacement list and undo', async ({
    page,
    baseURL,
  }) => {
    await page.goto(new URL('./?tools=draft', baseURL).href);
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await button('Open shared draft').click();
    const source = page.getByLabel('Shared text');
    const input = 'ID\tQty\nBlue2\t5\nRed\t5\nBlue1\t2';
    await source.fill(input);
    for (const s of ['Shared table', 'Filter export rows'])
      await page.getByText(s, { exact: true }).click();
    await page.getByLabel('Contains text', { exact: true }).fill('Blue');
    await page
      .getByRole('combobox', { name: 'Sort by match column', exact: true })
      .selectOption('1');
    for (const s of ['Check rows before export', 'Clean up rows', 'Use a correction list'])
      await page.getByText(s, { exact: true }).click();
    await page.getByRole('combobox', { name: 'Correction column' }).selectOption('1');
    await page.getByLabel('Original and replacement values').fill('5\t20\n2\t10');
    await button('Preview corrections').click();
    await expect(page.getByText(/2 affected · 0 removed/)).toBeVisible();
    await expect(source).toHaveValue(input);
    page.once('dialog', (dialog) => dialog.accept());
    await button('Apply to shared draft').click();
    await expect(source).toHaveValue('ID\tQty\nBlue2\t20\nRed\t5\nBlue1\t10');
    await button('Undo table change').click();
    await expect(source).toHaveValue(input);
  });
}
