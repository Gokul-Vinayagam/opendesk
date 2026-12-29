import { test, expect } from '@playwright/test';
test('shared table reviews the current formula before opening an editable copy', async ({
  page,
}) => {
  await page.goto('/?tools=draft');
  await page.getByRole('button', { name: 'Open shared draft' }).click();
  await page.getByLabel('Shared text').fill('6\t=A1*7');
  await page.getByText('Shared table', { exact: true }).click();
  await page.getByRole('button', { name: 'Preview shared formulas' }).click();
  await expect(page.getByRole('cell', { name: '42', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Save with reviewed formulas' }).click();
  await expect(page.getByRole('link', { name: 'Open formula workbook' })).toHaveAttribute(
    'href',
    /sheets\/\?id=/,
  );
  await page.getByLabel('Draft cell A1').fill('8');
  await expect(page.getByRole('link', { name: 'Open formula workbook' })).toHaveCount(0);
});
