import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
test('local translation memory matches complete cells and works in both directions', async ({
  page,
}) => {
  await page.goto('/?tools=assist');
  await page.getByText('Translation memory', { exact: true }).click();
  const text = page.getByLabel('Source text', { exact: true }),
    result = page.getByLabel('Result', { exact: true });
  await text.fill('Hello\tName\nExample');
  await page.getByLabel('Translation pairs').fill('Hello | வணக்கம்\nName | नाम');
  await page.getByRole('button', { name: 'Save translations', exact: true }).click();
  await expect(page.getByText('2 pairs saved locally.')).toBeVisible();
  const apply = page.getByRole('button', { name: 'Apply saved translations' });
  await apply.click();
  await expect(result).toHaveValue('வணக்கம்\tनाम\nExample');
  await page.getByRole('button', { name: 'List untranslated text' }).click();
  await expect(result).toHaveValue(/Row 2, cell 1 · 1× · Example/);
  await text.fill('Thanks. Hello');
  await page.getByRole('button', { name: 'Translate matching sentences' }).click();
  await expect(result).toHaveValue('Thanks. வணக்கம்');
  await text.fill('नाम');
  await page.getByLabel('Translate in reverse').check();
  await apply.click();
  await expect(result).toHaveValue('Name');
});
test('selective backup never downloads the entire library for an empty selection', async ({
  page,
}) => {
  await page.goto('/?tools=recovery');
  await page.getByText('Portable library backup', { exact: true }).click();
  const button = page.getByRole('button', { name: 'Download library backup', exact: true });
  await page.getByLabel('Choose files for backup').check();
  await expect(button).toBeDisabled();
  await page.getByLabel('Search files for backup').fill('nonexistent');
  await page.getByRole('button', { name: 'Select matches', exact: true }).click();
  await expect(button).toBeDisabled();
  await page.getByLabel('Choose files for backup').uncheck();
  await expect(button).toBeEnabled();
});

test('shared export filters leave the original text intact', async ({ page }) => {
  await page.goto('/?tools=draft');
  await page.getByRole('button', { name: 'Open shared draft' }).click();
  const source = page.getByLabel('Shared text');
  const text = 'Group\tScore\nEast\t2\nWest\t4';
  await source.fill(text);
  await page.getByText('Shared table', { exact: true }).click();
  await page.getByText('Filter export rows', { exact: true }).click();
  await page.getByLabel('Contains text', { exact: true }).fill('east');
  await expect(page.getByText('1 matching row', { exact: true })).toBeVisible();
  await page.getByRole('combobox', { name: 'Match column', exact: true }).selectOption('1');
  await page
    .getByRole('combobox', { name: 'Filter shared rows', exact: true })
    .selectOption('above');
  await page.getByLabel('Number to compare').fill('3');
  await expect(page.getByText('1 matching row', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Save filtered workbook' }).click();
  await expect(page.getByRole('link', { name: 'Open saved copy' })).toBeVisible();
  await expect(source).toHaveValue(text);
});

test('inspect conflicting keys and download selected rows without changing the draft', async ({
  page,
}) => {
  await page.goto('/?tools=draft');
  await page.getByRole('button', { name: 'Open shared draft' }).click();
  const source = page.getByLabel('Shared text'),
    value = 'Name\tCity\nAda\tPune\nAda\tYork\nBob\tYork';
  await source.fill(value);
  for (const label of ['Shared table', 'Filter export rows', 'Check rows before export'])
    await page.getByText(label, { exact: true }).click();
  await expect(page.getByText(/Row 3 · Key conflicts with row 2/)).toBeVisible();
  await page.getByRole('combobox', { name: 'Key column', exact: true }).selectOption('1');
  await expect(page.getByText(/Row 4 · Key conflicts with row 3/)).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search flagged rows' }).fill('York');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download flagged rows' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^Flagged[ _]rows\.csv$/);
  const csv = await readFile(await file.path(), 'utf8');
  expect(csv).toContain('"4","Key conflicts with row 3","Bob","York"');
  expect(csv).not.toContain('Ada');
  await expect(source).toHaveValue(value);
});

test('Writer warns about RTF extraction and creates an editable copy', async ({ page }) => {
  await page.goto('/writer/');
  await page.getByLabel('Import Writer document').setInputFiles({
    name: 'work.rtf',
    mimeType: 'application/rtf',
    buffer: Buffer.from('{\\rtf1\\ansi {\\b Daily report}\\par Final notes}'),
  });
  await expect(page.getByText(/RTF keeps basic text styles/)).toBeVisible();
  await page.getByRole('button', { name: 'Create imported copy' }).click();
  await expect(
    page.getByRole('textbox', { name: 'Document content' }).locator('strong'),
  ).toHaveText('Daily report');
  await expect(page.getByRole('textbox', { name: 'Document content' })).toContainText(
    'Final notes',
  );
});
