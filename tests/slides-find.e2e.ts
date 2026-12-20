import { test, expect } from '@playwright/test';

test('Search tables, undo a deck-wide edit, then restore and reopen it', async ({ page }, info) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await page.goto('/slides/');
  await button('New presentation').click();
  await button('Add text').click();
  await page.getByRole('textbox', { name: 'Object text', exact: true }).fill('Atlas status');
  const notes = page.getByRole('textbox', { name: 'Speaker notes', exact: true });
  await notes.fill('Ask Atlas about the draft');
  await button('Add table').click();
  const cell = page.getByLabel('Data row 2 column 2', { exact: true });
  await cell.fill('Atlas');
  await button('Duplicate slide').click();
  const dialog = page.getByRole('dialog', { name: 'Find and replace' });
  if (info.project.name.startsWith('mobile')) await button('Find and replace').click();
  else await page.keyboard.press('Control+f');
  const query = dialog.getByLabel('Find text');
  await expect(query).toBeFocused();
  await query.fill('Atlas');
  const result = dialog.getByRole('status');
  await expect(result).toContainText('1 of 4');
  await dialog.getByLabel('Include speaker notes').check();
  await query.press('Enter');
  await expect(result).toContainText('2 of 6');
  await expect(result).toContainText('Table · row 2, column 2');
  await expect(result.locator('mark')).toHaveText('Atlas');
  await dialog.getByLabel('Replace with').fill('Orion');
  await dialog.getByLabel('Whole words').check();
  await button('Next match').click();
  await expect(result).toContainText('Table');
  expect(await dialog.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  if (['chromium', 'mobile-chrome'].includes(info.project.name)) {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: 'docs/screenshots/slides-find-' + info.project.name + '.png' });
  }
  await button('Replace all').click();
  await button('Cancel').click();
  await expect(result).toContainText('2 of 6');
  await button('Replace all').click();
  await button('Confirm all').click();
  await expect(result).toContainText('Replaced 6');
  await button('Close search').click();
  await expect(notes).toHaveValue('Ask Orion about the draft');
  await button('Undo').click();
  await expect(notes).toHaveValue('Ask Atlas about the draft');
  await button('Redo').click();
  await expect(notes).toHaveValue('Ask Orion about the draft');
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
  await page.reload();
  await button('Find and replace').click();
  await expect(query).toHaveValue('');
  await expect(dialog.getByLabel('Whole words')).toBeChecked();
  await query.fill('Orion');
  await expect(result).toContainText('1 of 4');
  await button('Previous match').click();
  await expect(result).toContainText('4 of 4 · Slide 2');
  await dialog.getByLabel('Replace with').fill('Phoenix');
  await button('Replace').click();
  await expect(result).toContainText('Replaced 1');
  await query.fill('Phoenix');
  await button('Go to slide').click();
  await expect(cell).toHaveValue('Phoenix');
  await page
    .getByRole('navigation', { name: 'Slides', exact: true })
    .getByRole('button')
    .first()
    .click();
  await expect(notes).toHaveValue('Ask Orion about the draft');
  await button('Find and replace').click();
  await query.fill('Orion');
  await dialog.getByLabel('Current slide only').check();
  await expect(result).toContainText('1 of 2 · Slide 1');
  await query.press('Escape');
  await expect(dialog).toBeHidden();
});
