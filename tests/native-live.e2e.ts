import { expect, test } from '@playwright/test';
import { liveWorkbookTest, pairTabs } from './helpers/liveTabs';
import { cell, create, calculated } from './sheets-helpers';
test.setTimeout(90000);
liveWorkbookTest();
test('Overlapping live cell edits keep a conflict copy', async ({ page }) => {
  await create(page);
  const peer = await pairTabs(page);
  await calculated(peer);
  const value = peer.getByLabel('Cell value or formula');
  await value.fill('keep in copy');
  await cell(page, 'A1', 'keep in original');
  await peer.bringToFront();
  await value.press('Enter');
  await expect(peer.getByText('Saved a conflict copy', { exact: true })).toBeVisible({
    timeout: 12000,
  });
  await expect(value).toHaveValue('keep in copy');
  await page.reload();
  await calculated(page);
  await expect(page.getByLabel('Cell value or formula')).toHaveValue('keep in original');
});
test('Writer follows styled content and page layout, then stops listening', async ({ page }) => {
  await page.goto('/writer/');
  await page.getByRole('button', { name: 'Blank document', exact: true }).click();
  const body = page.getByRole('textbox', { name: 'Document content' });
  await expect(body).toBeVisible();
  const peer = await pairTabs(page);
  await page.bringToFront();
  await body.fill('Shared heading');
  await body.selectText();
  await page.getByRole('button', { name: 'Bold', exact: true }).click();
  await page.getByRole('tab', { name: 'Layout', exact: true }).click();
  await page.getByLabel('Header', { exact: true }).fill('Project header');
  await page.getByLabel('Orientation', { exact: true }).selectOption('landscape');
  await expect(page.locator('.writer-save')).toHaveText('Saved');
  await peer.bringToFront();
  await expect(peer.locator('.writer-prose strong')).toHaveText('Shared heading', {
    timeout: 15000,
  });
  await peer.getByRole('tab', { name: 'Layout', exact: true }).click();
  await expect(peer.getByLabel('Orientation', { exact: true })).toHaveValue('landscape');
  await expect(peer.getByLabel('Header', { exact: true })).toHaveValue('Project header');
  await peer.getByRole('button', { name: 'Live tabs', exact: true }).click();
  await peer.getByRole('button', { name: 'Stop syncing' }).click();
  await page.bringToFront();
  await body.fill('New version');
  await expect(page.locator('.writer-save')).toHaveText('Saved');
  await peer.bringToFront();
  await expect(peer.locator('.writer-prose strong')).toHaveText('Shared heading');
});
test('Slides updates the canvas and sends notes back', async ({ page }) => {
  await page.goto('/slides/');
  await page.getByRole('button', { name: 'New presentation', exact: true }).click();
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
  const peer = await pairTabs(page);
  await page.bringToFront();
  await page.getByRole('button', { name: 'Add text', exact: true }).click();
  await page.getByRole('textbox', { name: 'Object text', exact: true }).fill('Across tabs');
  await page.getByLabel('Object x', { exact: true }).fill('120');
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
  await peer.bringToFront();
  const item = peer.getByRole('button', { name: 'text: Across tabs', exact: true });
  await expect(item).toBeVisible({ timeout: 15000 });
  await expect.poll(() => item.evaluate((el) => (el as HTMLElement).style.left)).toBe('9.375%');
  await peer.getByLabel('Speaker notes', { exact: true }).fill('Peer review');
  await expect(peer.getByLabel('Presentation save status')).toHaveText('Saved');
  await page.bringToFront();
  await expect(page.getByLabel('Speaker notes', { exact: true })).toHaveValue('Peer review', {
    timeout: 15000,
  });
});
