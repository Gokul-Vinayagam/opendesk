import { test, expect } from '@playwright/test';
import * as XLSX from 'xlsx';
import { PDFDocument } from 'pdf-lib';
import { unzipSync, strFromU8 } from 'fflate';
import { create, cell, select, calculated, exported } from './sheets-helpers';
test.setTimeout(120000);
test('Sheets calculates, autosaves, recovers, navigates and works offline', async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await create(page);
  await page.getByLabel('Workbook name', { exact: true }).fill('Local planning');
  await cell(page, 'A1', '12');
  await cell(page, 'A2', '30');
  await cell(page, 'A3', '=SUM(A1:A2)');
  await expect(page.getByRole('gridcell', { name: 'A3: 42', exact: true })).toBeVisible();
  await cell(page, 'B1', 'தமிழ் café 😀');
  await page.getByLabel('Cell value or formula').fill('Recovered edit');
  await page.reload();
  await calculated(page);
  // Firefox may blur/commit before reload; otherwise the pending-edit journal restores it.
  if ((await page.getByLabel('Cell value or formula').inputValue()) !== 'Recovered edit')
    await select(page, 'B1');
  await expect(page.getByLabel('Cell value or formula')).toHaveValue('Recovered edit');
  await page.getByLabel('Cell value or formula').press('Enter');
  await calculated(page);
  const url = page.url();
  await page.getByLabel('Cell value or formula').fill('Immediate navigation');
  await page.getByRole('main').getByRole('link', { name: 'All files', exact: true }).click();
  const guard = page.getByRole('button', { name: 'Save and leave', exact: true });
  await expect(guard.or(page.getByRole('heading', { name: 'Make room for ideas.' }))).toBeVisible();
  if (await guard.isVisible()) await guard.click();
  await page.locator('.file-name').filter({ hasText: 'Local planning.opensheet' }).click();
  await calculated(page);
  await expect(
    page.getByRole('gridcell', { name: 'B1: Immediate navigation', exact: true }),
  ).toBeVisible();
  await page.reload();
  await calculated(page);
  expect(page.url()).toBe(url);
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await calculated(page);
  await cell(page, 'A1', '15');
  await expect(page.getByRole('gridcell', { name: 'A3: 45', exact: true })).toBeVisible();
  await context.setOffline(false);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await calculated(page);
  await expect(page.getByRole('gridcell', { name: 'A3: 42', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await calculated(page);
  await expect(page.getByRole('gridcell', { name: 'A3: 45', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
test('Sheets edits formats, validation, sorting, filters, names and pivot data', async ({
  page,
}) => {
  await create(page, 'Sales report');
  await select(page, 'B2:B4');
  await page.getByRole('button', { name: 'Bold', exact: true }).click();
  await page.getByRole('tab', { name: 'Data', exact: true }).click();
  await page.getByLabel('Range name', { exact: true }).fill('Revenue');
  await page.getByRole('button', { name: 'Name selection', exact: true }).click();
  await cell(page, 'F1', '=SUM(Revenue)');
  await expect(page.getByRole('gridcell', { name: 'F1: 4200', exact: true })).toBeVisible();
  await select(page, 'E2:E4');
  await page.getByLabel('Validation type').selectOption('list');
  await page.getByLabel('Allowed values (comma separated)').fill('Yes,No');
  await page.getByRole('button', { name: 'Validate selection', exact: true }).click();
  await select(page, 'E2');
  await page.getByLabel('Cell value or formula').fill('Wrong');
  await page.getByLabel('Cell value or formula').press('Enter');
  await expect(page.getByLabel('Workbook save status')).toHaveText('Editing cell…');
  await expect(page.getByRole('alert')).toContainText('Choose a listed value');
  await cell(page, 'E2', 'Yes');
  await select(page, 'A2:D4');
  await page.getByLabel('Data column', { exact: true }).fill('B');
  await page.getByRole('button', { name: 'Sort descending', exact: true }).click();
  await calculated(page);
  await expect(page.getByRole('gridcell', { name: 'A2: March', exact: true })).toBeVisible();
  await page.getByLabel('Data column', { exact: true }).fill('A');
  await page.getByLabel('Filter contains').fill('March');
  await page.getByRole('button', { name: 'Apply filter', exact: true }).click();
  await expect(page.getByRole('gridcell', { name: 'A3: February', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await select(page, 'A1:D4');
  await page.getByLabel('Group column', { exact: true }).fill('A');
  await page.getByLabel('Value column', { exact: true }).fill('B');
  await page.getByRole('button', { name: 'Create pivot sheet', exact: true }).click();
  await page.getByRole('tab', { name: 'Pivot 2', exact: true }).click();
  await calculated(page);
  await expect(page.getByRole('gridcell', { name: 'B2: 1600', exact: true })).toBeVisible();
});
test('Sheets exports real workbooks, JSON, text and searchable PDF without changing the source', async ({
  page,
}) => {
  await create(page, 'Monthly budget');
  await cell(page, 'F1', 'தமிழ் 98765');
  await select(page, 'B2:B4');
  await page.getByRole('button', { name: 'Bold', exact: true }).click();
  const xlsx = await exported(page, 'xlsx'),
    parsed = XLSX.read(xlsx.data, { type: 'buffer' });
  expect(parsed.Sheets.Sheet1.D5.v).toBe(130);
  expect(parsed.Sheets.Sheet1.D5.f).toBe('SUM(D2:D4)');
  expect(parsed.Sheets.Sheet1.F1.v).toBe('தமிழ் 98765');
  expect(strFromU8(unzipSync(xlsx.data)['xl/styles.xml'])).toContain('<b/>');
  const json = JSON.parse((await exported(page, 'json')).data.toString()) as {
    opendeskSheets: { sheets: { cells: Record<string, { input: string }> }[] };
  };
  expect(json.opendeskSheets.sheets[0].cells.D5.input).toBe('=SUM(D2:D4)');
  for (const format of ['ods', 'xls']) {
    const out = await exported(page, format, format === 'xls');
    const b = XLSX.read(out.data, { type: 'buffer' });
    expect(b.Sheets.Sheet1.D5.v).toBe(130);
  }
  for (const format of ['csv', 'tsv'])
    expect((await exported(page, format)).data.toString()).toContain('தமிழ் 98765');
  await page.getByLabel('Print area', { exact: true }).fill('A1:F5');
  await page.getByRole('button', { name: 'Print preview', exact: true }).click();
  await expect(page.locator('.sheet-print-preview')).toContainText('தமிழ் 98765');
  const pdf = await exported(page, 'pdf');
  expect((await PDFDocument.load(pdf.data)).getPageCount()).toBeGreaterThan(0);
  await page.goto('/');
  await page.locator('.file-name').filter({ hasText: 'Monthly budget-Sheet1.pdf' }).click();
  await page.getByPlaceholder('Search this PDF').fill('98765');
  await expect(page.getByText('1 pages found')).toBeVisible();
  await page.goto('/sheets/');
  await page
    .getByLabel('Import spreadsheet')
    .setInputFiles({ name: xlsx.name, mimeType: 'application/octet-stream', buffer: xlsx.data });
  await calculated(page);
  await select(page, 'D5');
  await expect(page.getByRole('gridcell', { name: 'D5: 130', exact: true })).toBeVisible();
  await page.goto('/');
  await expect(
    page.locator('.file-name').filter({ hasText: /Monthly[ _]budget\.opensheet/ }),
  ).toHaveCount(2);
});
test('Sheets adjusts references, protects cells, charts and stays responsive', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await create(page, 'Sales report');
  await page.getByRole('tab', { name: 'Layout', exact: true }).click();
  await page.getByLabel('Freeze rows').selectOption('1');
  await page.getByLabel('Freeze columns').selectOption('1');
  await select(page, 'A2');
  await page.getByRole('button', { name: 'Insert row before', exact: true }).click();
  await calculated(page);
  await expect(page.getByRole('gridcell', { name: 'D3: 2100', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await calculated(page);
  await select(page, 'A1:D4');
  await page.getByRole('tab', { name: 'Charts', exact: true }).click();
  await page.getByLabel('Chart title').fill('Quarterly sales');
  await page.getByRole('button', { name: 'Chart selection', exact: true }).click();
  await expect(page.getByRole('img', { name: /Quarterly sales/ })).toBeVisible();
  await page.getByText('Chart data', { exact: true }).click();
  await expect(page.locator('.sheet-chart table')).toContainText('1600');
  await page.getByText('Worksheet settings', { exact: true }).click();
  await page.getByRole('button', { name: 'Protect sheet', exact: true }).click();
  await expect(page.getByLabel('Cell value or formula')).toBeDisabled();
  await page.getByRole('button', { name: 'Unprotect sheet', exact: true }).click();
  await expect(page.getByLabel('Cell value or formula')).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({
    path: `docs/screenshots/sheets-${test.info().project.name}.png`,
    fullPage: true,
  });
  expect(errors).toEqual([]);
});
test('Sheets imports originals safely and shows useful errors', async ({ page }) => {
  await page.goto('/sheets/');
  await page.getByLabel('Import spreadsheet').setInputFiles({
    name: 'broken.xlsx',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('broken'),
  });
  await expect(page.getByRole('alert')).toContainText('Cannot read this archive');
  await page.getByLabel('Import spreadsheet').setInputFiles({
    name: 'source.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Name,Code\nதமிழ்,00123'),
  });
  await calculated(page);
  await expect(page.getByRole('gridcell', { name: 'B2: 00123', exact: true })).toBeVisible();
  await page.goto('/');
  await expect(page.locator('.file-name').filter({ hasText: 'source.csv' })).toBeVisible();
  await expect(page.locator('.file-name').filter({ hasText: 'source.opensheet' })).toBeVisible();
  await page.goto('/sheets/?id=missing');
  await expect(page.getByRole('alert')).toContainText('Workbook not found');
});
