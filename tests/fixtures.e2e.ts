import { test, expect } from '@playwright/test';
import { resolve } from 'node:path';
const fixture = (name: string) => resolve('fixtures', name);
for (const [name, count] of [
  ['rotated.pdf', 3],
  ['form-fields.pdf', 1],
  ['bookmarks.pdf', 3],
  ['300-pages.pdf', 300],
  ['scanned-image-only.pdf', 1],
] as const) {
  test(`opens ${name} without crashing`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/');
    await page.getByLabel('Choose files to open').setInputFiles(fixture(name));
    await page.locator('.file-name').filter({ hasText: name }).click();
    await expect(
      page.getByText(`${count} ${count === 1 ? 'page' : 'pages'}`, { exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('img', { name: 'Page 1', exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  });
}
test('shows a friendly error for a truncated PDF', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Choose files to open').setInputFiles(fixture('truncated.pdf'));
  await page.locator('.file-name').filter({ hasText: 'truncated.pdf' }).click();
  await expect(page.getByRole('heading', { name: 'Could not open PDF' })).toBeVisible();
  await expect(page.getByText(/damaged or incomplete/)).toBeVisible();
});
test('protected PDF asks for password, retries, and explains editing limit', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Choose files to open').setInputFiles(fixture('password-protected.pdf'));
  await page.locator('.file-name').filter({ hasText: 'password-protected.pdf' }).click();
  await page.getByLabel('PDF password').fill('incorrect');
  await page.getByRole('button', { name: 'Open PDF' }).click();
  await expect(page.getByText('Incorrect password. Try again.')).toBeVisible();
  await page.getByLabel('PDF password').fill('opendesk-test');
  await page.getByRole('button', { name: 'Open PDF' }).click();
  await expect(page.getByText('1 page', { exact: true })).toBeVisible();
  if (await page.getByRole('button', { name: 'Mobile rotate' }).isVisible())
    await page.getByRole('button', { name: 'Mobile rotate' }).click();
  else await page.getByRole('button', { name: 'Rotate', exact: true }).click();
  await expect(page.getByText(/password-protected PDF can be viewed/)).toBeVisible();
});
