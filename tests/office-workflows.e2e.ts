import { test, expect } from '@playwright/test';
test('visual recipe changes reorder and execute checked steps', async ({ page }) => {
  await page.goto('/?tools=extensions');
  await page.getByLabel('Source text', { exact: true }).fill(' price? \n report ');
  await page.getByText('Build a recipe', { exact: true }).click();
  await page.getByLabel('New operation').selectOption('extract questions');
  await page.getByRole('button', { name: 'Add step', exact: true }).click();
  await page.getByRole('button', { name: 'Move step 5 up' }).click();
  await expect(page.getByLabel('Operation 4', { exact: true })).toHaveValue('extract questions');
  await page.getByRole('button', { name: 'Test on text' }).click();
  await expect(page.getByLabel('Result', { exact: true })).toHaveValue('1. price?');
});
test('shared draft columns transpose and undo restores the original draft', async ({ page }) => {
  await page.goto('/?tools=draft');
  await page.getByRole('button', { name: 'Open shared draft' }).click();
  const box = page.getByLabel('Shared text');
  await box.fill('Name\tCost\nTea\t6');
  await page.getByText('Shared table', { exact: true }).click();
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Transpose shared table' }).click();
  await expect(box).toHaveValue('Name\tTea\nCost\t6');
  await page.getByRole('button', { name: 'Undo table change' }).click();
  await expect(box).toHaveValue('Name\tCost\nTea\t6');
});
