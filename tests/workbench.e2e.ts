import { test, expect, type Page } from '@playwright/test';
import { create, select } from './sheets-helpers';
test.setTimeout(90000);
const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click();
test('workbench fits a phone and saves an editable result from a local extension', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  await page.getByRole('link', { name: 'Workbench', exact: true }).click();
  await page.getByLabel('Source text').fill('Read\nRead\nCheck budget by Friday.');
  await page.getByLabel('Question or keywords').fill('budget');
  await click(page, 'Find passages');
  await expect(page.getByLabel('Result', { exact: true })).toHaveValue(/Check budget/);
  await page.getByRole('link', { name: 'Extensions' }).click();
  await click(page, 'Install locally');
  await click(page, 'Run Clean checklist');
  await expect(page.getByLabel('Result', { exact: true })).toHaveValue(
    '1. Read\n2. Check budget by Friday.',
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await click(page, 'Save a text copy');
  await expect(page.getByRole('link', { name: 'Open in Writer' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to files' }).click();
  await expect(page.locator('.file-name')).toContainText('Extension result.txt');
});
test('notes propagate between tabs, survive reopening and preserve a snapshot', async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  for (const p of [page, other]) {
    await p.goto('/?tools=notes');
    await click(p, 'Open room');
    await expect(p.getByLabel('New note', { exact: true })).toBeVisible();
  }
  await page.getByLabel('New note', { exact: true }).fill('First draft');
  await click(page, 'Post note');
  await click(other, 'Revise');
  await other.getByLabel('Revise note').fill('Second draft');
  await click(other, 'Save revision');
  await expect(page.locator('[aria-live="polite"] .item')).toContainText('Second draft');
  await page.reload();
  await click(page, 'Open room');
  await expect(page.locator('[aria-live="polite"] .item')).toContainText('Second draft');
  await click(page, 'Save snapshot');
  await expect(page.getByRole('link', { name: 'Open snapshot in Writer' })).toBeVisible();
  await other.close();
});
test('sheet script preview commits as a single undo step', async ({ page }) => {
  await create(page);
  await page.getByRole('tab', { name: 'Tools', exact: true }).click();
  await click(page, 'Python editor');
  await page.getByText('Example script', { exact: true }).click();
  await click(page, 'Use example in empty editor');
  await click(page, 'Preview script');
  await click(page, 'Apply script');
  await click(page, 'Close pane');
  await select(page, 'B5');
  await expect(page.getByLabel('Cell value or formula')).toHaveValue('25');
  await click(page, 'Undo');
  await select(page, 'B5');
  await expect(page.getByLabel('Cell value or formula')).toHaveValue('');
});
