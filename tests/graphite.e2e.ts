import { test, expect } from '@playwright/test';
test('Workspace appearance, phone navigation and local file search', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  const root = page.locator('html');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(page.getByRole('heading', { name: 'Make room for ideas.' })).toBeVisible();
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await button('Appearance').click();
  await expect(button('Signal red')).toHaveAttribute('aria-pressed', 'true');
  await button('Light').click();
  await button('Close appearance').click();
  await page.reload();
  await expect(root).toHaveAttribute('data-theme', 'light');
  await button('Open menu').click();
  await expect(page.getByRole('navigation', { name: 'Primary navigation' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button('Open menu')).toBeFocused();
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('searchbox')).toBeFocused();
  for (const width of [320, 360, 768, 1024, 1366]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(page.getByRole('link', { name: 'Workbench' })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  }
});
