import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
test('choose an incoming record and keep the shared text intact', async ({ page }) => {
  await page.goto('/?tools=draft');
  await page.getByRole('button', { name: 'Open shared draft' }).click();
  const original = 'Name\tCity\nAda\tPune\nBob\tYork';
  const field = page.getByLabel('Shared text');
  await field.fill(original);
  for (const label of [
    'Shared table',
    'Filter export rows',
    'Check rows before export',
    'Compare another table',
  ])
    await page.getByText(label, { exact: true }).click();
  await page
    .getByLabel('Incoming table', { exact: true })
    .fill('City\tName\nParis\tAda\nBath\tSam');
  const save = page.getByRole('button', { name: 'Save reconciled workbook' });
  await expect(save).toBeDisabled();
  await page.getByRole('combobox', { name: 'Keep for Ada' }).selectOption('Incoming');
  await save.click();
  await expect(page.getByRole('link', { name: 'Open reconciled workbook' })).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download reconciled CSV' }).click(),
  ]);
  const csv = await readFile(await download.path(), 'utf8');
  expect(csv).toContain('"Ada","Paris"');
  expect(csv).toContain('"Bob","York"');
  expect(csv).toContain('"Sam","Bath"');
  await expect(field).toHaveValue(original);
});
test('batch intake keeps only one copy of repeated input', async ({ page }) => {
  await page.goto('/?tools=sync');
  await page.getByText('Review multiple files', { exact: true }).click();
  const file = {
    name: 'Project notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Original notes'),
  };
  const input = page.getByLabel('Choose files to compare');
  await input.setInputFiles([file, file]);
  await expect(page.getByText(/Project notes.txt · Duplicate/)).toBeVisible();
  await page.getByRole('button', { name: 'Select only new files' }).click();
  await page.getByRole('button', { name: 'Save selected copies (1)' }).click();
  await expect(page.getByText(/Project notes.txt · Saved/)).toBeVisible();
  await input.setInputFiles([file]);
  await expect(page.getByText(/Project notes.txt · Already here/)).toBeVisible();
});
