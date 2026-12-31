import { test, expect, type Page } from '@playwright/test';
import { Document, Packer, Paragraph, TextRun } from 'docx';
import { PDFDocument } from 'pdf-lib';
import { defaultSetup, paragraph } from '../src/features/writer/model';
import { readFile } from 'node:fs/promises';
test.setTimeout(75000);
const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
async function prepare(page: Page, name: string, first: Buffer, next: Buffer) {
  await page.goto('/?tools=sync');
  await page.getByText('Review multiple files', { exact: true }).click();
  const load = (buffer: Buffer) =>
    page
      .getByLabel('Choose files to compare')
      .setInputFiles({ name, mimeType: 'application/octet-stream', buffer });
  await load(first);
  await click(page, 'Select only new files');
  await click(page, 'Save selected copies (1)');
  await expect(page.getByText(name + ' · Saved', { exact: false }).first()).toBeVisible();
  await load(next);
  await click(page, 'Review formatted changes · ' + name);
  await expect(page.getByLabel('Take incoming version')).toBeVisible({ timeout: 20000 });
}
test('review formatted paragraphs, exchange decisions and keep a new Writer copy', async ({
  page,
}) => {
  const body = (one: string, two: string) =>
    Buffer.from(
      JSON.stringify({
        version: 1,
        id: 'review',
        name: 'Terms',
        setup: defaultSetup,
        body: { type: 'doc', content: [paragraph(one), paragraph(two)] },
      }),
    );
  await prepare(page, 'Terms.opendoc', body('Total 10', 'Monday'), body('Total 25', 'Tuesday'));
  await page.getByLabel('Show flagged items only').check();
  await expect(page.getByLabel('Incoming', { exact: true })).toHaveValue(/Total 25/);
  await page.getByLabel('Take incoming version').check();
  await page.getByText('Exchange review choices', { exact: true }).click();
  const incoming = page.waitForEvent('download');
  await click(page, 'Download choices');
  const data = await readFile(await (await incoming).path());
  expect(data.toString()).not.toContain('Total');
  await click(page, 'Clear all choices');
  await page
    .getByLabel('Load choices')
    .setInputFiles({ name: 'choices.json', mimeType: 'application/json', buffer: data });
  await click(page, 'Add suggested choices');
  await page.getByLabel('Show flagged items only').uncheck();
  await click(page, 'Next item');
  await expect(page.getByLabel('Take incoming version')).not.toBeChecked();
  await page.getByLabel('Create local review draft with excerpts').check();
  await click(page, 'Save formatted copy');
  await expect(page.getByRole('link', { name: 'Merged Terms.opendoc' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open review draft' })).toBeVisible();
});
test('select a matching DOCX run and retain a separate Office package', async ({ page }) => {
  const doc = (text: string) =>
    Packer.toBuffer(
      new Document({
        sections: [
          { children: [new Paragraph({ children: [new TextRun({ text, bold: true })] })] },
        ],
      }),
    );
  await prepare(page, 'Contract.docx', await doc('Old fee'), await doc('New fee'));
  await expect(page.getByLabel('Incoming', { exact: true })).toHaveValue('New fee');
  await page.getByLabel('Take incoming version').check();
  await click(page, 'Save formatted copy');
  await expect(page.getByRole('link', { name: 'Merged Contract.docx' })).toBeVisible({
    timeout: 15000,
  });
});
test('preview both PDF pages side by side and save an independent page selection', async ({
  page,
}) => {
  async function pdf(width: number) {
    const doc = await PDFDocument.create();
    doc.addPage([width, 300]).drawText('Width ' + width);
    return Buffer.from(await doc.save());
  }
  await prepare(page, 'Plan.pdf', await pdf(200), await pdf(240));
  await expect(page.locator('canvas[aria-label="Incoming page 1"]')).toBeVisible({
    timeout: 20000,
  });
  await page.getByLabel('Take incoming version').check();
  await click(page, 'Save formatted copy');
  await expect(page.getByRole('link', { name: 'Merged Plan.pdf' })).toBeVisible({ timeout: 15000 });
});
