import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { unzipSync, strFromU8 } from 'fflate';
test('generate two editable workbooks from shared rows and keep the original file', async ({
  page,
}) => {
  await page.goto('/?tools=draft');
  await page.getByRole('button', { name: 'Open shared draft' }).click();
  await page.getByLabel('Shared text').fill('Welcome {{Name}}');
  await page.getByText('Shared table', { exact: true }).click();
  await page.getByRole('button', { name: 'Save as workbook', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Open saved copy' })).toBeVisible();
  await page.goto('/?tools=split');
  await page.getByText('Use a file as a template', { exact: true }).click();
  await page.getByLabel('Template source').selectOption({ label: 'Shared table.opensheet' });
  await page.getByLabel('New project name').fill('Team');
  await page.getByText('Create a batch from rows', { exact: true }).click();
  const records = page.getByRole('textbox', { name: 'Batch records', exact: true });
  await records.fill('Name\nAda\nLin');
  await page.getByRole('button', { name: 'Prepare batch', exact: true }).click();
  const download = page.getByRole('button', { name: 'Download projects', exact: true });
  await expect(download).toBeVisible({ timeout: 15000 });
  const [zip] = await Promise.all([page.waitForEvent('download'), download.click()]);
  const entries = unzipSync(new Uint8Array(await readFile(await zip.path())));
  expect(Object.keys(entries)).toEqual(['Team 01.xlsx', 'Team 02.xlsx']);
  for (const [key, expected] of [
    ['Team 01.xlsx', 'Welcome Ada'],
    ['Team 02.xlsx', 'Welcome Lin'],
  ]) {
    const parts = unzipSync(entries[key]);
    expect(
      Object.entries(parts)
        .filter(([p]) => p.endsWith('.xml'))
        .some(([, v]) => strFromU8(v).includes(expected)),
    ).toBe(true);
  }
  await records.fill('Name\nNew');
  await expect(download).toHaveCount(0);
  await expect(
    page.getByRole('combobox', { name: 'Template source', exact: true }).locator('option:checked'),
  ).toHaveText('Shared table.opensheet');
});
