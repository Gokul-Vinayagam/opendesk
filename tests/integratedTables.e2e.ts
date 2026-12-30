import { test, expect } from '@playwright/test';
import { blankBook } from '../src/features/sheets/model';
test('load CSV and reconcile translation pairs without silently saving', async ({ page }) => {
  await page.goto('/?tools=assist');
  await page.getByText('Translation memory', { exact: true }).click();
  await page.getByText('Load a table', { exact: true }).click();
  await page.getByLabel('Table file', { exact: true }).setInputFiles({
    name: 'pairs.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Thanks,Merci\nYes,Oui'),
  });
  await page.getByRole('button', { name: 'Use table values' }).click();
  const pairs = page.getByLabel('Translation pairs', { exact: true });
  await expect(pairs).toHaveValue('Thanks\tMerci\nYes\tOui');
  await page.getByText('Check rows before export', { exact: true }).click();
  await page.getByText('Compare another table', { exact: true }).click();
  await page
    .getByRole('textbox', { name: 'Incoming table', exact: true })
    .fill('Thanks\tMerci beaucoup\nNo\tNon');
  await page
    .getByRole('combobox', { name: 'Keep for Thanks', exact: true })
    .selectOption('Incoming');
  await page.getByRole('button', { name: 'Use translation pairs', exact: true }).click();
  await expect(pairs).toHaveValue('Thanks\tMerci beaucoup\nYes\tOui\nNo\tNon');
  await page.reload();
  await page.getByText('Translation memory', { exact: true }).click();
  await expect(pairs).toBeEnabled();
  await expect(pairs).toHaveValue('');
});
test('read calculated values from a workbook range in a shared review', async ({ page }) => {
  await page.goto('/?tools=draft');
  await page.getByRole('button', { name: 'Open shared draft' }).click();
  const original = 'ID\tAmount\nAda\t1\nLin\t2';
  await page.getByLabel('Shared text').fill(original);
  for (const label of [
    'Shared table',
    'Filter export rows',
    'Check rows before export',
    'Compare another table',
    'Load a table',
  ])
    await page.getByText(label, { exact: true }).click();
  const book = blankBook();
  book.sheets[0].cells = {
    A1: { input: 'ID' },
    B1: { input: 'Amount' },
    A2: { input: 'Ada' },
    B2: { input: '=2+3' },
    A3: { input: 'Lin' },
    B3: { input: '2' },
  };
  await page.getByLabel('Table file', { exact: true }).setInputFiles({
    name: 'sales.opensheet',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(book)),
  });
  await page.getByRole('button', { name: 'Use table values' }).click();
  await expect(page.getByRole('textbox', { name: 'Incoming table', exact: true })).toHaveValue(
    'ID\tAmount\nAda\t5\nLin\t2',
    { timeout: 15000 },
  );
  await page.getByRole('combobox', { name: 'Keep for Ada', exact: true }).selectOption('Incoming');
  await page.getByRole('button', { name: 'Save reviewed slides', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Open saved copy' })).toBeVisible();
  await expect(page.getByLabel('Shared text')).toHaveValue(original);
});
