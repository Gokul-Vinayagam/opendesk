import { test, expect } from '@playwright/test';
test('repair translation pairs and invalidate the preview when the source changes', async ({
  page,
}) => {
  await page.goto('/?tools=assist');
  await page.getByText('Translation memory', { exact: true }).click();
  const source = page.getByLabel('Translation pairs', { exact: true });
  const input = 'Blue\tBleu\nRed\tBleu\nBlue\tBleu';
  await source.fill(input);
  for (const name of ['Check rows before export', 'Clean up rows'])
    await page.getByText(name, { exact: true }).click();
  await page.getByRole('combobox', { name: 'Correction column' }).selectOption('1');
  await page.getByRole('textbox', { name: 'Find in column', exact: true }).fill('Bleu');
  await page.getByRole('textbox', { name: 'Corrected text', exact: true }).fill('bleu');
  await page.getByLabel('Remove duplicate records').check();
  const preview = page.getByRole('button', { name: 'Preview corrections' }),
    apply = page.getByRole('button', { name: 'Use translation pairs', exact: true });
  await preview.click();
  await expect(page.getByText(/3 affected · 1 removed/)).toBeVisible();
  await page.getByRole('button', { name: 'Clear correction selection' }).click();
  await expect(apply).toHaveCount(0);
  await page.getByLabel('Apply correction to row 1', { exact: true }).check();
  await expect(page.getByText(/1 affected · 0 removed/)).toBeVisible();
  await expect(source).toHaveValue(input);
  await source.fill(input.replace('Red\tBleu', 'Red\tRouge'));
  await expect(apply).toHaveCount(0);
  await preview.click();
  await apply.click();
  await expect(source).toHaveValue('Blue\tbleu\nRed\tRouge');
});
test('apply reviewed changes to an unfiltered draft and undo them', async ({ page }) => {
  await page.goto('/?tools=draft');
  await page.getByRole('button', { name: 'Open shared draft' }).click();
  const source = page.getByLabel('Shared text');
  const input = 'ID\tQty\nBlue\t5\nID\tQty\nRed\t1';
  await source.fill(input);
  for (const name of [
    'Shared table',
    'Filter export rows',
    'Check rows before export',
    'Clean up rows',
  ])
    await page.getByText(name, { exact: true }).click();
  await page.getByLabel('Remove repeated headings').check();
  await page.getByRole('button', { name: 'Preview corrections' }).click();
  await expect(page.getByText(/1 affected · 1 removed/)).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Apply to shared draft' }).click();
  await expect(source).toHaveValue('ID\tQty\nBlue\t5\nRed\t1');
  await page.getByRole('button', { name: 'Undo table change' }).click();
  await expect(source).toHaveValue(input);
});
test('keep just one incoming device change and save an independent text copy', async ({ page }) => {
  await page.goto('/?tools=sync');
  await page.getByText('Review multiple files', { exact: true }).click();
  const source = page.getByLabel('Choose files to compare');
  const load = (v: string) =>
    source.setInputFiles({ name: 'Schedule.txt', mimeType: 'text/plain', buffer: Buffer.from(v) });
  await load('Monday\nWorkshop\n3 pm');
  await page.getByRole('button', { name: 'Select only new files' }).click();
  await page.getByRole('button', { name: 'Save selected copies (1)' }).click();
  await expect(page.getByText(/Schedule.txt · Saved/)).toBeVisible();
  await load('Tuesday\nWorkshop\n5 pm');
  await page.getByRole('button', { name: /Compare saved text · Schedule/ }).click();
  await page.getByText('Review changed lines', { exact: true }).click();
  await page.getByLabel('Use this incoming change').check();
  await page.getByRole('button', { name: 'Next change', exact: true }).click();
  await expect(page.getByLabel('Use this incoming change')).not.toBeChecked();
  await page.getByText('Preview merged text', { exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Merged text', exact: true })).toHaveValue(
    'Tuesday\nWorkshop\n3 pm',
  );
  await page.getByRole('button', { name: 'Save merged text copy' }).click();
  await expect(page.getByRole('link', { name: 'Open merged copy' })).toBeVisible();
});
