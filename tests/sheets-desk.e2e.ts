import { expect, test, type Page } from '@playwright/test';
import { create, cell, select, calculated } from './sheets-helpers';
import { readFile } from 'node:fs/promises';
import { unzipSync, strFromU8 } from 'fflate';
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
const tab = (p: Page, name: string) => p.getByRole('tab', { name, exact: true }).click();
test('select, total, trace and inspect calculated data through the ribbon', async ({ page }) => {
  await create(page);
  await cell(page, 'A1', '10');
  await cell(page, 'A2', '30');
  await select(page, 'A1:A2');
  await expect(page.locator('.sh-stats')).toContainText('Sum 40');
  await tab(page, 'Formulas');
  await button(page, 'AutoSum').click();
  await calculated(page);
  await expect(page.getByLabel('Cell value or formula')).toHaveValue('=SUM(A1:A2)');
  await button(page, 'Trace precedents').click();
  await expect(page.locator('.sh-match')).toHaveCount(2);
  await button(page, 'Clear trace').click();
  await tab(page, 'Premium');
  await button(page, 'Data analysis').click();
  await expect(page.locator('.sh-pane')).toContainText('Median');
  await expect(page.locator('.sh-pane')).toContainText('40');
  await button(page, 'Close pane').click();
  await button(page, 'Compress file').click();
  const download = page.waitForEvent('download');
  await page
    .locator('.sh-pane')
    .getByRole('button', { name: 'Compress file', exact: true })
    .click();
  const zip = unzipSync(await readFile(await (await download).path()));
  expect(JSON.parse(strFromU8(zip['workbook.opensheet'])).sheets[0].cells.A3.input).toBe(
    '=SUM(A1:A2)',
  );
});
test('split values, annotate, protect and reopen an editable range', async ({ page }) => {
  await create(page);
  await cell(page, 'A1', 'City,Amount');
  await tab(page, 'Data');
  await button(page, 'Text to columns').click();
  await button(page, 'Split text').click();
  await calculated(page);
  await expect(page.getByRole('gridcell', { name: 'B1: Amount', exact: true })).toBeVisible();
  await tab(page, 'Review');
  await button(page, 'Comments').click();
  await page.getByLabel('Note on A1').fill('Editable');
  await button(page, 'Edit ranges').click();
  await button(page, 'Allow edits in A1').click();
  await page.locator('.sh-ribbon').getByRole('button', { name: 'Protection', exact: true }).click();
  await page
    .locator('.sh-pane')
    .getByRole('button', { name: 'Protect sheet', exact: true })
    .click();
  await cell(page, 'A1', 'Place');
  await page.reload();
  await calculated(page);
  await expect(page.getByLabel('Cell value or formula')).toHaveValue('Place');
  await expect(page.getByRole('gridcell', { name: 'A1: Place', exact: true })).toHaveAttribute(
    'title',
    'Editable',
  );
  await select(page, 'B1');
  await expect(page.getByLabel('Cell value or formula')).toBeDisabled();
});
test('all ribbon tabs fit the viewport and zoom and invoice tools work', async ({ page }) => {
  await create(page);
  for (const name of [
    'Home',
    'Insert',
    'Page Layout',
    'Formulas',
    'Data',
    'Review',
    'View',
    'Tools',
    'Premium',
  ]) {
    await tab(page, name);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      name,
    ).toBe(true);
  }
  await tab(page, 'View');
  await page.getByLabel('Gridlines', { exact: true }).uncheck();
  await expect(page.getByRole('grid')).toHaveAttribute('data-grid', 'false');
  await tab(page, 'Tools');
  await button(page, 'Invoice maker').click();
  await button(page, 'Create invoice').click();
  await cell(page, 'B2', '3');
  await cell(page, 'C2', '100');
  await select(page, 'D14');
  await expect(page.getByLabel('Cell value or formula')).toHaveValue('=D12+D13');
  await expect(page.getByRole('gridcell', { name: 'D14: 354.00', exact: true })).toBeVisible();
});
