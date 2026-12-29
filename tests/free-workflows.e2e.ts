import { test, expect } from '@playwright/test';
test('edits a shared table, saves a workbook and reuses it as a project template', async ({
  page,
}) => {
  await page.goto('/?tools=draft');
  await page.getByRole('button', { name: 'Open shared draft' }).click();
  await expect(page.getByLabel('Shared text')).toBeEnabled();
  await page.getByText('Shared table', { exact: true }).click();
  await page.getByLabel('Draft cell A1').fill('Team');
  await page.getByRole('button', { name: 'Add draft column' }).click();
  await page.getByLabel('Draft cell B1').fill('Notes');
  await expect(page.getByLabel('Shared text')).toHaveValue('Team\tNotes');
  await page.getByRole('button', { name: 'Save as workbook' }).click();
  const link = page.getByRole('link', { name: 'Open saved copy' });
  await expect(link).toHaveAttribute('href', /\/sheets\/\?id=/);
  const original = await link.getAttribute('href');
  await page.goto('/?tools=split');
  await page.getByText('Use a file as a template', { exact: true }).click();
  await page.getByLabel('Template source').selectOption({ label: 'Shared table.opensheet' });
  await page.getByLabel('New project name').fill('Team project');
  await page.getByRole('button', { name: 'Create project', exact: true }).click();
  const next = page.getByRole('link', { name: /Open and edit · Team project/ });
  await expect(next).toHaveAttribute('href', /\/sheets\/\?id=/);
  expect(await next.getAttribute('href')).not.toBe(original);
});
