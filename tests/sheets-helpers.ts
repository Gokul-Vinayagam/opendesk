import { expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
export async function create(page: Page, template = 'Blank workbook') {
  await page.goto('/sheets/');
  await page.getByRole('button', { name: template, exact: template === 'Blank workbook' }).click();
  await expect(page.getByLabel('Workbook save status')).toHaveText('Saved');
  await calculated(page);
}
export async function calculated(page: Page) {
  await expect(page.getByLabel('Calculation status')).toHaveText('Calculated', { timeout: 30000 });
}
export async function select(page: Page, range: string) {
  await page.getByLabel('Selected range', { exact: true }).fill(range);
  await page.getByLabel('Selected range', { exact: true }).press('Enter');
}
export async function cell(page: Page, address: string, value: string) {
  await select(page, address);
  await page.getByLabel('Cell value or formula').fill(value);
  await page.getByLabel('Cell value or formula').press('Enter');
  await expect(page.getByLabel('Workbook save status')).toHaveText('Saved');
  await calculated(page);
}
export async function exported(page: Page, format: string, valuesOnly = false) {
  await calculated(page);
  await page.getByRole('tab', { name: 'File', exact: true }).click();
  await page.getByLabel('Workbook export format').selectOption(format);
  if (valuesOnly) await page.getByLabel('Export calculated values only', { exact: false }).check();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export workbook', exact: true }).click();
  const d = await pending;
  await expect(page.getByText('Export saved as', { exact: false })).toBeVisible({ timeout: 30000 });
  return { data: await readFile(await d.path()), name: d.suggestedFilename() };
}
