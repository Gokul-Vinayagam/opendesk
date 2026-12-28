import { test, expect } from '@playwright/test';
test('Sort a selection, save an independent deck and undo a confirmed deletion', async ({
  page,
}, info) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await page.goto('/slides/');
  await button('Project proposal').click();
  await page.getByRole('tab', { name: 'Show', exact: true }).click();
  await button('Slide sorter').click();
  const dialog = page.getByRole('dialog', { name: 'Slide sorter' });
  const thumbs = dialog.getByRole('group', { name: 'Select slides' }).getByRole('button');
  await expect(thumbs).toHaveCount(4);
  if (info.project.name === 'chromium') {
    await thumbs.nth(2).click({ modifiers: ['Shift'] });
    await expect(dialog.getByText('3 of 4 selected')).toBeVisible();
    await thumbs.nth(1).click();
  } else await thumbs.nth(2).click();
  await expect(dialog.getByText('2 of 4 selected')).toBeVisible();
  await expect(thumbs.nth(0).locator('.slide-stage')).toBeVisible();
  expect(await dialog.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  if (['chromium', 'mobile-chrome'].includes(info.project.name)) {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: 'docs/screenshots/slides-sorter-' + info.project.name + '.png' });
  }
  await dialog.getByLabel('Move selected slides').selectOption('4');
  await expect(thumbs.nth(2)).toHaveAccessibleName('3. The opportunity');
  await expect(thumbs.nth(3)).toHaveAccessibleName('4. Delivery plan');
  await button('Save selection as copy').click();
  await expect(dialog.getByRole('status')).toContainText(
    'Saved Project proposal selection.openslides',
  );
  await button('Hide').click();
  await expect(thumbs.nth(3)).toHaveAccessibleName(/hidden/);
  await button('Delete').click();
  await button('Cancel').click();
  await expect(thumbs).toHaveCount(4);
  await button('Delete').click();
  await button('Confirm delete').click();
  await expect(thumbs).toHaveCount(2);
  await button('Close sorter').click();
  await button('Undo').click();
  const film = page.getByRole('navigation', { name: 'Slides', exact: true }).getByRole('button');
  await expect(film).toHaveCount(4);
  await expect(film.nth(2)).toHaveAccessibleName(/hidden/);
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
  await page.getByRole('link', { name: 'All files', exact: true }).first().click();
  await page
    .locator('.file-name')
    .filter({ hasText: 'Project proposal selection.openslides' })
    .first()
    .click();
  await expect(film).toHaveCount(2);
  await expect(film.first()).toHaveAccessibleName('1. The opportunity');
  await expect(film.last()).toHaveAccessibleName('2. Delivery plan');
});

test('Move a selected group before a target slide', async ({ page }, info) => {
  await page.goto('/slides/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Project proposal').click();
  await page.getByRole('tab', { name: 'Show', exact: true }).click();
  await button('Slide sorter').click();
  const group = page.getByRole('group', { name: 'Select slides' }).getByRole('button');
  await group.nth(1).click();
  if (info.project.name === 'chromium') await group.first().dragTo(group.last());
  else await page.getByLabel('Move selected slides').selectOption('3');
  await expect(group.first()).toHaveAccessibleName('1. Delivery plan');
  await expect(group.nth(1)).toHaveAccessibleName('2. The opportunity');
  await expect(group.nth(2)).toHaveAccessibleName('3. Proposed solution');
});
