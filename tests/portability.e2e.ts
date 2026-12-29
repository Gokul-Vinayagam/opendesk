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
