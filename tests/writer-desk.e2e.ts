import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { unzipSync, strFromU8 } from 'fflate';
test.setTimeout(90000);
test.use({ actionTimeout: 12000 });
const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click();
const tab = (p: Page, name: string) => p.getByRole('tab', { name, exact: true }).click();
const story = (p: Page) => p.getByRole('textbox', { name: 'Document content' });
async function write(p: Page, text: string) {
  await p.goto('/writer/');
  await click(p, 'Blank document');
  await story(p).fill(text);
  await expect(p.locator('.writer-save')).toHaveText('Saved');
}
async function download(page: Page, button: string) {
  const file = page.waitForEvent('download', { timeout: 24000 });
  await click(page, button);
  return readFile(await (await file).path());
}
test('comment anchors survive reload and travel with an explicit Word review copy', async ({
  page,
}) => {
  await write(page, 'Original sentence');
  await story(page).press('ControlOrMeta+a');
  await tab(page, 'Review');
  await click(page, 'New comment');
  await page.getByLabel('Comment text').fill('Verify source');
  await click(page, 'Add comment');
  await expect(story(page).locator('[data-writer-tag=comment]')).toHaveText('Original sentence');
  await expect(page.locator('.writer-save')).toHaveText('Saved');
  await page.reload();
  await tab(page, 'Review');
  await click(page, 'Comments');
  await expect(page.getByText('Verify source', { exact: true })).toBeVisible();
  await click(page, 'Close');
  await click(page, 'Restrict editing');
  await page.getByLabel('Include review comments').check();
  const data = unzipSync(await download(page, 'Download review DOCX'));
  expect(strFromU8(data['word/comments.xml'])).toContain('Verify source');
  expect(strFromU8(data['word/settings.xml'])).toContain('readOnly');
  await click(page, 'Close');
  await click(page, 'Comments');
  await click(page, 'Resolve comment');
  await click(page, 'Close');
  await expect(story(page)).toHaveText('Original sentence');
});
test('track changes, reload and reject an edit, with read mode and return to editing', async ({
  page,
}) => {
  await write(page, 'First draft');
  await tab(page, 'Review');
  await click(page, 'Track changes');
  await click(page, 'Start tracking');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await story(page).fill('Second draft');
  await expect(page.locator('.writer-save')).toHaveText('Saved');
  await page.reload();
  await tab(page, 'Review');
  await click(page, 'Review changes');
  await expect(page.locator('.wd-diff')).toBeVisible();
  await click(page, 'Reject all');
  await expect(page.getByText('No pending changes.')).toBeVisible();
  await click(page, 'Close');
  await expect(story(page)).toHaveText('First draft');
  await click(page, 'Read mode');
  await expect(story(page)).toHaveAttribute('contenteditable', 'false');
  await click(page, 'Exit read mode');
  await expect(story(page)).toHaveAttribute('contenteditable', 'true');
});
test('mail merge makes two distinct DOCX files and leaves the template unchanged', async ({
  page,
}) => {
  await write(page, 'Welcome {{Name}}');
  await tab(page, 'References');
  await click(page, 'Mail merge');
  await page.getByLabel('Recipient list').setInputFiles({
    name: 'names.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Name,City\nRavi,Chennai\nDev,Mumbai'),
  });
  await expect(page.getByText(/2 recipients/)).toBeVisible();
  const archive = unzipSync(await download(page, 'Download letters ZIP'));
  expect(Object.keys(archive)).toHaveLength(2);
  for (const [i, name] of ['Ravi', 'Dev'].entries())
    expect(
      strFromU8(unzipSync(archive['letter-00' + (i + 1) + '.docx'])['word/document.xml']),
    ).toContain('Welcome ' + name);
  await click(page, 'Close');
  await expect(story(page)).toHaveText('Welcome {{Name}}');
});
test('apply custom page design and find the export command by keyboard', async ({ page }) => {
  await write(page, 'Quarterly review');
  await tab(page, 'Layout');
  await click(page, 'Custom margins');
  await page.getByLabel('top margin', { exact: true }).fill('12.7');
  await page.getByLabel('Page border', { exact: true }).check();
  await page.getByLabel('Watermark', { exact: true }).fill('DRAFT');
  await click(page, 'Apply custom margins');
  await expect(page.locator('.wd-watermark')).toHaveText('DRAFT');
  await click(page, 'Export');
  const zip = unzipSync(await download(page, 'DOCX'));
  const xml = strFromU8(zip['word/document.xml']);
  expect(xml).toContain('w:top="720"');
  expect(xml).toContain('w:pgBorders');
  await click(page, 'Find a tool');
  const search = page.getByRole('searchbox', { name: 'Search Writer tools' });
  await search.fill('Export images');
  await search.press('Enter');
  const image = await download(page, 'Download images');
  expect(image.subarray(1, 4).toString()).toBe('PNG');
});
test('create real chart and equation images and reopen the document offline', async ({
  page,
  context,
}) => {
  await write(page, 'Team priorities');
  await story(page).press('ControlOrMeta+End');
  await tab(page, 'Insert');
  await click(page, 'Chart');
  await click(page, 'Insert as image');
  await expect(story(page).locator('img')).toHaveCount(1);
  const chart = await story(page).locator('img').first().getAttribute('src');
  await story(page).press('ControlOrMeta+End');
  await story(page).locator('img').first().click();
  await click(page, 'Equation');
  await expect(page.locator('.wd-equation .katex')).toBeVisible();
  await click(page, 'Insert equation image');
  await expect(story(page).locator('img')).toHaveCount(2);
  await expect(page.locator('.writer-save')).toHaveText('Saved');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await context.setOffline(true);
  await page.reload();
  await expect(story(page).locator('img')).toHaveCount(2);
  expect((await story(page).locator('img').first().getAttribute('src')) === chart).toBe(true);
  await expect(story(page).locator('img').last()).toHaveAttribute('alt', /frac/);
  await expect(story(page)).toContainText('Team priorities');
  await context.setOffline(false);
});
test('build editable slides and check all tabs stay inside the workspace', async ({ page }) => {
  await write(page, 'A small team completed the design.');
  for (const name of [
    'Home',
    'Insert',
    'Layout',
    'References',
    'Review',
    'View',
    'Tools',
    'Assist',
  ]) {
    await tab(page, name);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  await click(page, 'Generate slides');
  await click(page, 'Create presentation');
  await page.getByRole('link', { name: 'Open presentation' }).click();
  await expect(page).toHaveURL(/slides\/\?id=/);
  await expect(
    page.getByRole('button', { name: 'text: A small team completed the design.', exact: true }),
  ).toBeVisible();
});
