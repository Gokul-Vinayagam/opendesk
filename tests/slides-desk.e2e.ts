import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { unzipSync, strFromU8 } from 'fflate';
import { legacyBytes } from './legacyDeck';
test.setTimeout(75000);
test.use({ actionTimeout: 12000 });
const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click();
const tab = (p: Page, name: string) => p.getByRole('tab', { name, exact: true }).click();
const saved = (p: Page) => expect(p.getByLabel('Presentation save status')).toHaveText('Saved');
async function start(p: Page) {
  await p.goto('/slides/');
  await click(p, 'Project proposal');
  await saved(p);
}
async function take(p: Page, name: string) {
  const pending = p.waitForEvent('download');
  await click(p, name);
  return unzipSync(await readFile(await (await pending).path()));
}
test('Open legacy PPT, edit recovered Unicode text and inspect the new PowerPoint package', async ({
  page,
}) => {
  await page.goto('/slides/');
  await page
    .getByLabel('Open PPTX, ODP or OpenDesk presentation')
    .setInputFiles({
      name: 'Classic.ppt',
      mimeType: 'application/vnd.ms-powerpoint',
      buffer: legacyBytes(),
    });
  await expect(page.getByText(/PPT text recovery only/)).toBeVisible();
  await click(page, 'Create editable copy');
  await click(page, 'text: தமிழ் report');
  await page.getByLabel('Object text', { exact: true }).fill('தமிழ் plan');
  await click(page, 'Toggle underline');
  await saved(page);
  await tab(page, 'Export');
  const archive = await take(page, 'Export PPTX');
  const xml = strFromU8(archive['ppt/slides/slide1.xml']);
  expect(xml).toContain('தமிழ் plan');
  expect(xml).toContain('u="sng"');
  expect(xml).not.toContain('deleted');
  await page.goto('/');
  await expect(page.locator('.file-name').filter({ hasText: 'Classic.ppt' })).toBeVisible();
});
test('Private feedback, custom show order, links and non-destructive layout survive reload', async ({
  page,
}) => {
  await start(page);
  await tab(page, 'Review');
  await click(page, 'New comment');
  await page.getByLabel('Comment on slide 1').fill('Please verify the margin');
  await click(page, 'Add comment');
  await expect(page.getByText('Please verify the margin')).toBeVisible();
  await click(page, 'Close tool');
  await page.locator('.slide-workspace .slide-object').last().click();
  await tab(page, 'Insert');
  await click(page, 'Link and action');
  await page.getByLabel('Or jump to slide').selectOption({ index: 3 });
  await click(page, 'Save action');
  await tab(page, 'Show');
  await click(page, 'Custom show');
  await page.getByLabel('Show name').fill('Brief');
  await click(page, 'Clear order');
  const dialog = page.getByRole('dialog', { name: 'Custom show' });
  await dialog.getByRole('checkbox').nth(2).check();
  await dialog.getByRole('checkbox').first().check();
  await click(page, 'Save custom show');
  await saved(page);
  await page.reload();
  await click(page, 'Open slide comments');
  await expect(page.getByText('Please verify the margin')).toBeVisible();
  await click(page, 'Close tool');
  await tab(page, 'Show');
  await click(page, 'Custom show');
  await click(page, 'Play Brief');
  const show = page.getByRole('dialog', { name: 'Presentation', exact: true });
  await expect(show.getByText(/Slide 1 \/ 2/)).toBeVisible();
  await expect(show.getByText('Delivery plan', { exact: true })).toBeVisible();
  await click(page, 'Next');
  await show.locator('.slide-object:enabled').last().click();
  await expect(show.getByText(/Slide 1 \/ 2/)).toBeVisible();
  await click(page, 'Exit presentation');
});
test('Slide effects, grid, zoom, handouts and generated pictures work offline', async ({
  page,
  context,
}) => {
  await start(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await context.setOffline(true);
  await tab(page, 'Transitions');
  await page.getByLabel('Transition gallery').selectOption('blinds');
  await tab(page, 'Animations');
  await page.getByLabel('Animate object').selectOption({ index: 1 });
  await page.getByLabel('Entrance gallery').selectOption('diamond');
  await expect(page.getByLabel('Ribbon Animation effect', { exact: true })).toHaveValue('diamond');
  await tab(page, 'View');
  await page.getByLabel('Gridlines', { exact: true }).check();
  await expect(page.locator('.sd-Gridlines')).toBeVisible();
  await page.getByLabel('Slide zoom', { exact: true }).press('End');
  await expect(page.getByLabel('Slide zoom', { exact: true })).toHaveValue('200');
  await click(page, 'Fit to window');
  await click(page, 'Handout master');
  await page.getByLabel('Slides per page').selectOption('4');
  await click(page, 'Preview handout');
  await expect(page.locator('.sd-print section')).toHaveCount(1);
  await expect(page.locator('.sd-print .slide-stage')).toHaveCount(4);
  await click(page, 'Close tool');
  await tab(page, 'Export');
  await click(page, 'Picture deck');
  const picture = await take(page, 'Create picture PPTX');
  expect(strFromU8(picture['ppt/slides/slide4.xml'])).toContain('<p:pic>');
  expect(
    Object.keys(picture).some((k) => k.startsWith('ppt/media/') && picture[k][0] === 137),
  ).toBe(true);
  await context.setOffline(false);
});
test('Every tab fits on mobile and desktop, and command search inserts an editable cover', async ({
  page,
}) => {
  await start(page);
  for (const name of [
    'Home',
    'Insert',
    'Design',
    'Layers',
    'Transitions',
    'Animations',
    'Show',
    'Review',
    'View',
    'Tools',
    'Assist',
    'Export',
  ]) {
    await tab(page, name);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      name,
    ).toBe(true);
  }
  await click(page, 'Find a tool');
  await page.getByLabel('Search tools').fill('Create cover');
  await click(page, 'Create cover');
  await page.getByLabel('Cover title').fill('Spring launch');
  await click(page, 'Insert cover');
  await expect(
    page.getByRole('button', { name: 'text: Spring launch', exact: true }),
  ).toBeVisible();
  await saved(page);
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'text: Spring launch', exact: true }),
  ).toBeVisible();
});
