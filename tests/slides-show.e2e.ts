import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { strFromU8, unzipSync } from 'fflate';
import { PDFDocument } from 'pdf-lib';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });
const saved = (page: Page) =>
  expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
async function download(page: Page, format: string) {
  const pending = page.waitForEvent('download');
  await button(page, 'Export ' + format).click();
  const file = await pending;
  await expect(page.getByText('Export saved as a separate copy.')).toBeVisible();
  return readFile(await file.path());
}
test('Timed playback skips hidden slides, resumes, loops and starts from a selected slide', async ({
  page,
}) => {
  await page.goto('/slides/');
  await button(page, 'Project proposal').click();
  await saved(page);
  const thumbs = page.getByRole('navigation', { name: 'Slides', exact: true }).getByRole('button');
  await thumbs.nth(1).click();
  await tab(page, 'Show').click();
  await page.getByLabel('Hide slide from show').check();
  await expect(button(page, 'Present from here')).toBeDisabled();
  await thumbs.nth(2).click();
  await page.getByLabel('Loop show').check();
  await page.getByLabel('Auto-advance').check();
  const seconds = page.getByLabel('Seconds per step');
  await seconds.fill('1');
  await seconds.press('Enter');
  await saved(page);
  await page.reload();
  await thumbs.nth(2).click();
  await tab(page, 'Show').click();
  await expect(seconds).toHaveValue('1');
  await expect(page.getByLabel('Loop show')).toBeChecked();
  await button(page, 'Present from here').click();
  const dialog = page.getByRole('dialog', { name: 'Presentation', exact: true });
  const jump = dialog.getByLabel('Jump to slide');
  await expect(jump.locator('option')).toHaveCount(3);
  await expect(jump).toHaveValue('1');
  await button(page, 'Pause timing').click();
  await expect(dialog.getByText(/Slide 2 \/ 3 · 0:0[2-9]/)).toBeVisible();
  await button(page, 'Resume timing').click();
  await expect(jump).toHaveValue('2');
  await button(page, 'Next').click();
  await expect(jump).toHaveValue('0');
  await jump.selectOption('2');
  await expect(dialog.getByText('Next steps', { exact: true })).toBeVisible();
  await button(page, 'Exit presentation').click();
});
test('PPTX preserves timing and visibility, PDF omits hidden slides unless requested', async ({
  page,
}) => {
  await page.goto('/slides/');
  await button(page, 'New presentation').click();
  await button(page, 'Add slide').click();
  await tab(page, 'Design').click();
  await page.getByLabel('Transition', { exact: true }).selectOption('wipe left');
  await tab(page, 'Show').click();
  await page.getByLabel('Auto-advance').check();
  await page.getByLabel('Hide slide from show').check();
  await saved(page);
  await tab(page, 'Export').click();
  const zip = unzipSync(await download(page, 'PPTX'));
  const xml = strFromU8(zip['ppt/slides/slide2.xml']);
  expect(xml).toContain('show="0"');
  expect(xml).toContain('advTm="5000"');
  expect(xml).toContain('<p:wipe dir="l"/>');
  expect((await PDFDocument.load(await download(page, 'PDF'))).getPageCount()).toBe(1);
  await page.getByLabel('Include hidden slides in PDF').check();
  expect((await PDFDocument.load(await download(page, 'PDF'))).getPageCount()).toBe(2);
});
test('ODP opens from All files offline, creates an editable copy and preserves the original file', async ({
  page,
  context,
}) => {
  await page.goto('/slides/');
  await button(page, 'New presentation').click();
  await page.getByLabel('Presentation name').fill('Team update');
  await button(page, 'Add table').click();
  await page.getByLabel('Data row 2 column 2', { exact: true }).fill('145');
  await page.getByLabel('Speaker notes', { exact: true }).fill('Results & next steps');
  await saved(page);
  await tab(page, 'Export').click();
  const zip = unzipSync(await download(page, 'ODP'));
  expect(strFromU8(zip['content.xml'])).toContain('145');
  expect(strFromU8(zip['META-INF/manifest.xml'])).toContain(
    'application/vnd.oasis.opendocument.presentation',
  );
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.goto('/');
  await context.setOffline(true);
  const record = page.locator('.file-name').filter({ hasText: 'Team update.odp' });
  await record.click();
  await expect(page.getByText('Review imported presentation')).toBeVisible();
  await button(page, 'Create editable copy').click();
  await saved(page);
  await expect(page.getByRole('textbox', { name: 'Speaker notes' })).toHaveValue(
    'Results & next steps',
  );
  await button(page, 'table: object').click();
  const cell = page.getByLabel('Data row 2 column 2', { exact: true });
  await expect(cell).toHaveValue('145');
  await cell.fill('200');
  await saved(page);
  await page.goto('/');
  await expect(record).toHaveCount(1);
  await record.click();
  await button(page, 'Create editable copy').click();
  await button(page, 'table: object').click();
  await expect(cell).toHaveValue('145');
});
test('Object entrances respect click groups and relative duration without another click', async ({
  page,
}) => {
  await page.goto('/slides/');
  await button(page, 'New presentation').click();
  for (const [name, effect, trigger] of [
    ['One', 'fade', 'click'],
    ['Two', 'iris', 'with'],
    ['Three', 'slide', 'after'],
  ]) {
    await button(page, 'Add text').click();
    await page.getByRole('textbox', { name: 'Object text', exact: true }).fill(name);
    await page.getByLabel('Animation effect', { exact: true }).selectOption(effect);
    await page.getByLabel('Animation trigger', { exact: true }).selectOption(trigger);
  }
  await saved(page);
  await page.reload();
  await button(page, 'Present').click();
  const dialog = page.getByRole('dialog', { name: 'Presentation', exact: true });
  const object = (name: string) => dialog.locator('[aria-label="text: ' + name + '"]');
  for (const name of ['One', 'Two', 'Three']) await expect(object(name)).toBeHidden();
  await button(page, 'Next').click();
  await expect(object('Two')).toBeVisible();
  await expect(object('Three').locator('.slide-object-content')).toHaveCSS(
    'animation-delay',
    '0.5s',
  );
  await expect(button(page, 'Next')).toBeDisabled();
  await expect
    .poll(() =>
      object('Two')
        .locator('.slide-object-content')
        .evaluate((el) => el.getAnimations().map((a) => a.playState)),
    )
    .toContain('finished');
});
