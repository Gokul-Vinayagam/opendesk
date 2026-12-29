import { test, expect, type Page } from '@playwright/test';
test.setTimeout(90000);
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });
test('Writer shows template contents, applies styles, navigates the outline and changes zoom without altering content', async ({
  page,
}) => {
  await page.goto('/writer/');
  await button(page, 'Education').click();
  await expect(page.locator('.writer-template')).toHaveCount(2);
  await expect(page.locator('.writer-template').first()).toContainText('Assignment title');
  await button(page, 'All').click();
  await button(page, 'Blank document').click();
  const editor = page.getByRole('textbox', { name: 'Document content' });
  await expect(editor).toBeVisible();
  const narrow = page.viewportSize()!.width < 768;
  await editor.fill('Field notes');
  if (narrow) await button(page, 'More formatting').click();
  await page.getByLabel('Style', { exact: true }).selectOption('1');
  await expect(editor.locator('h1')).toHaveText('Field notes');
  if (narrow) await button(page, 'More formatting').click();
  await button(page, 'Document outline').click();
  await button(page, 'Field notes').click();
  await expect(editor).toBeFocused();
  await button(page, 'Close outline').click();
  await button(page, 'Zoom in').click();
  await expect(button(page, 'Reset zoom')).toHaveText('110%');
  await button(page, 'Reset zoom').click();
  await expect(button(page, 'Reset zoom')).toHaveText('100%');
  await button(page, 'Collapse ribbon').click();
  await expect(page.getByRole('tabpanel')).toBeHidden();
  await button(page, 'Focus mode').click();
  await expect(tab(page, 'Home')).toBeHidden();
  await page.keyboard.press('Escape');
  await button(page, 'Expand ribbon').click();
  await tab(page, 'Home').press('ArrowRight');
  await expect(tab(page, 'Insert')).toHaveAttribute('aria-selected', 'true');
  await editor.press('ControlOrMeta+f');
  await expect(page.getByLabel('Find text', { exact: true })).toBeFocused();
  await tab(page, 'Home').click();
  await expect(editor.locator('h1')).toHaveText('Field notes');
  await expect(page.locator('.writer-save')).toHaveText('Saved');
  await page.reload();
  await expect(editor.locator('h1')).toHaveText('Field notes');
});
test('Writer switches themes without losing work and keeps narrow layouts within the viewport', async ({
  page,
}) => {
  await page.goto('/writer/');
  await button(page, 'Blank document').click();
  const editor = page.getByRole('textbox', { name: 'Document content' });
  await editor.fill('Brief');
  await button(page, 'Appearance').click();
  for (const [name, value] of [
    ['AMOLED', 'amoled'],
    ['High contrast', 'contrast'],
    ['Light', 'light'],
    ['Dark', 'dark'],
  ]) {
    await button(page, name).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', value);
  }
  await button(page, 'Blue').click();
  await button(page, 'Close appearance').click();
  await expect(page.locator('.writer-save')).toHaveText('Saved');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'blue');
  await expect(editor).toHaveText('Brief');
  const mobile = page.viewportSize()!.width < 768;
  for (const width of mobile ? [360, 390] : [768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 820 });
    await expect
      .poll(() =>
        page.evaluate(() =>
          ['.writer-workspace', '.writer-tabs', '.writer-tools', '.writer-counts'].filter((s) => {
            const node = document.querySelector(s)!;
            return node.scrollWidth > node.clientWidth + 1;
          }),
        ),
      )
      .toEqual([]);
  }
  await button(page, 'Export').click();
  await expect(button(page, 'DOCX')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button(page, 'Export')).toBeFocused();
  await expect(editor).toHaveText('Brief');
});

test('List markers and the formatting brush apply to actual selected text', async ({ page }) => {
  await page.goto('/writer/');
  await button(page, 'Blank document').click();
  const editor = page.getByRole('textbox', { name: 'Document content' });
  // Make both paragraphs plain first. A new line can inherit stored marks
  // differently when the selection was moved by a touch toolbar.
  await editor.fill('Garden');
  await editor.press('ControlOrMeta+End');
  await editor.press('Enter');
  await editor.pressSequentially('Window');
  const line = editor.locator('p').last();
  await expect(line).toHaveText('Window');
  await editor.locator('p').first().selectText();
  await button(page, 'Bold').click();
  await expect(editor.locator('strong')).toHaveText('Garden');
  const more = button(page, 'More formatting');
  if (await more.isVisible()) await more.click();
  await button(page, 'Copy formatting').click();
  await expect(line.locator('strong')).toHaveCount(0);
  await line.selectText();
  await button(page, 'Apply copied formatting').click();
  await expect(line.locator('strong')).toHaveText('Window');
  await button(page, 'Bullets').click();
  await expect(editor.locator('ul')).toHaveCSS('list-style-type', 'disc');
  await expect(editor.locator('li strong')).toHaveText('Window');
  await editor.locator('li p').selectText();
  await page.keyboard.press('ControlOrMeta+b');
  await expect(editor.locator('li strong')).toHaveCount(0);
  await expect(editor.locator('li')).toHaveText('Window');
  await expect(editor.locator('strong')).toHaveText('Garden');
});
