import { test, expect, type Page } from '@playwright/test';
import { create, cell, select, calculated, exported } from './sheets-helpers';
test.setTimeout(120000);
const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });
const grid = (page: Page, name: string) => page.getByRole('gridcell', { name, exact: true });
test('A linked two-way pivot refreshes after edits, survives reload and detaches with undo', async ({
  page,
}, info) => {
  await create(page, 'Sales report');
  for (const [at, value] of [
    ['A1', 'Region'],
    ['A2', 'West'],
    ['A3', 'West'],
    ['A4', 'East'],
    ['C2', 'Blue'],
    ['C3', 'Green'],
    ['C4', 'Blue'],
  ])
    await cell(page, at, value);
  await select(page, 'A1:C4');
  await tab(page, 'Data').click();
  await page.getByText('Pivot options', { exact: true }).click();
  await page.getByLabel('Split by column').fill('C');
  await page.getByRole('button', { name: 'Create pivot sheet' }).click();
  await expect(tab(page, 'Pivot 2')).toBeVisible({ timeout: 30000 });
  await calculated(page);
  await expect(grid(page, 'B2: 1200')).toBeVisible();
  await expect(grid(page, 'D2: 2600')).toBeVisible();
  await expect(grid(page, 'D4: 4200')).toBeVisible();
  await expect(page.getByLabel('Cell value or formula')).toBeDisabled();
  await expect(page.getByLabel('Workbook save status')).toHaveText('Saved');
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo(0, 0);
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  expect(
    await page
      .locator('.pivot-summary button, .sheets-ribbon button')
      .evaluateAll((buttons) =>
        buttons.every((b) => b.scrollWidth <= b.clientWidth + 1 && b.clientHeight <= 62),
      ),
  ).toBe(true);
  if (process.env.SHEETS_SCREENSHOTS)
    await page.screenshot({
      path: 'docs/screenshots/sheets-pivot-' + info.project.name + '.png',
      scale: 'css',
      fullPage: true,
    });
  await page.getByRole('button', { name: 'View source' }).click();
  await cell(page, 'B2', '1800');
  await tab(page, 'Pivot 2').click();
  await page.getByRole('button', { name: 'Refresh pivot' }).click();
  await expect(grid(page, 'D4: 4800')).toBeVisible({ timeout: 30000 });
  await expect(page.getByLabel('Workbook save status')).toHaveText('Saved');
  await page.reload();
  await tab(page, 'Pivot 2').click();
  await calculated(page);
  await expect(grid(page, 'B2: 1800')).toBeVisible();
  await tab(page, 'File').click();
  await tab(page, 'Summary').click();
  await page.getByRole('button', { name: 'Edit pivot' }).click();
  await expect(page.getByLabel('Source range')).toHaveValue('A1:C4');
  await page.getByLabel('Aggregate').selectOption('median');
  await page.getByRole('button', { name: 'Update pivot' }).click();
  await expect(grid(page, 'D4: 1600')).toBeVisible({ timeout: 30000 });
  await expect(tab(page, 'Pivot 2')).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'Detach to edit' }).click();
  await expect(page.getByLabel('Cell value or formula')).toBeEnabled();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Refresh pivot' })).toBeVisible();
});
test('An exported XLSX reopens with working dropdowns, conditional colors and page setup', async ({
  page,
}) => {
  await create(page);
  await select(page, 'B2:B4');
  await tab(page, 'Data').click();
  await page.getByLabel('Validation type').selectOption('list');
  await page.getByLabel('Allowed values').fill('Draft,Done,தமிழ்');
  await page.getByRole('button', { name: 'Validate selection' }).click();
  await select(page, 'B2');
  await page.getByLabel('Choose value for B2').selectOption('தமிழ்');
  await expect(grid(page, 'B2: தமிழ்')).toBeVisible();
  await select(page, 'C2:C4');
  await page.getByLabel('Compare value').fill('5');
  await page.getByRole('button', { name: 'Add condition' }).click();
  await cell(page, 'C2', '7');
  await tab(page, 'File').click();
  await page.getByLabel('Print area').fill('A1:');
  await expect(page.getByRole('button', { name: 'Export workbook' })).toBeDisabled();
  await page.getByLabel('Print area').fill('A1:D5');
  await page.getByLabel('Landscape').check();
  const { data, name } = await exported(page, 'xlsx');
  await page.goto('/sheets/');
  await page.getByLabel('Import spreadsheet').setInputFiles({
    name,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: data,
  });
  await calculated(page);
  await expect(grid(page, 'B2: தமிழ்')).toBeVisible();
  await expect(grid(page, 'C2: 7')).toHaveCSS('background-color', 'rgb(220, 238, 228)');
  await select(page, 'B2');
  await page.getByLabel('Choose value for B2').selectOption('Done');
  await expect(grid(page, 'B2: Done')).toBeVisible();
  await cell(page, 'C2', '4');
  await expect(grid(page, 'C2: 4')).not.toHaveCSS('background-color', 'rgb(220, 238, 228)');
  await tab(page, 'File').click();
  await expect(page.getByLabel('Print area')).toHaveValue('A1:D5');
  await expect(page.getByLabel('Landscape')).toBeChecked();
});
