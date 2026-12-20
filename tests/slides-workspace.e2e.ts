import { test, expect } from '@playwright/test';
test('Ribbon keyboard controls, layer editing, slide thumbnails and transition persistence', async ({
  page,
}, info) => {
  await page.goto('/slides/');
  await page.getByRole('button', { name: 'Project proposal', exact: true }).click();
  const saved = page.getByLabel('Presentation save status');
  await expect(saved).toHaveText('Saved');
  const nav = page.getByRole('navigation', { name: 'Slides', exact: true });
  await expect(nav.getByRole('button')).toHaveCount(4);
  await expect(nav.locator('.slide-stage').first()).toBeVisible();
  await expect(page.locator('.slide-export-host .slide-stage')).toHaveCount(0);
  if (['chromium', 'mobile-chrome'].includes(info.project.name)) {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `docs/screenshots/slides-workspace-${info.project.name}.png` });
  }
  const tab = (name: string) => page.getByRole('tab', { name, exact: true });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Collapse ribbon').click();
  await expect(button('Add slide')).toBeHidden();
  await tab('Insert').press('ArrowRight');
  await expect(tab('Design')).toHaveAttribute('aria-selected', 'true');
  const transition = page.getByLabel('Transition', { exact: true });
  const duration = page.getByLabel('Transition duration', { exact: true });
  await transition.selectOption('iris');
  await duration.press('End');
  await expect(duration).toHaveValue('3');
  await button('Apply transition to all').click();
  await expect(saved).toHaveText('Saved');
  await page.reload();
  await nav.getByRole('button').nth(1).click();
  await tab('Design').click();
  await expect(transition).toHaveValue('iris');
  await expect(duration).toHaveValue('3');
  await tab('Design').press('ArrowRight');
  const layer = page.getByLabel('Object layer', { exact: true });
  const count = await layer.locator('option').count();
  await layer.selectOption({ index: 1 });
  await button('Duplicate object').click();
  await expect(layer.locator('option')).toHaveCount(count + 1);
  await button('Center horizontally').click();
  const width = Number(await page.getByLabel('Object width', { exact: true }).inputValue());
  await expect(page.getByLabel('Object x', { exact: true })).toHaveValue(
    String((1280 - width) / 2),
  );
  await button('Undo').click();
  await button('Undo').click();
  await expect(layer.locator('option')).toHaveCount(count);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await button('Present').click();
  await button('Next').click();
  await expect(page.getByText(/Slide 2 \/ 4/)).toBeVisible();
  expect(
    await page.locator('.slide-present-page').evaluate((el) => el.getAnimations().length),
  ).toBe(0);
});
test('Slides keeps all tools inside the viewport at phone, tablet and desktop widths', async ({
  page,
}, info) => {
  await page.goto('/slides/');
  await page.getByRole('button', { name: 'New presentation', exact: true }).click();
  await page.getByRole('button', { name: 'Add text', exact: true }).click();
  const widths =
    info.project.name === 'chromium'
      ? [360, 390, 768, 1024, 1440, 1920]
      : [page.viewportSize()!.width];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    for (const name of ['Insert', 'Design', 'Layers', 'Show', 'Export']) {
      await page.getByRole('tab', { name, exact: true }).click();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        name + ' at ' + width,
      ).toBeLessThanOrEqual(width);
    }
  }
});
test('Copy objects between slides, transfer formatting and undo without changing the source', async ({
  page,
}) => {
  await page.goto('/slides/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const tab = (name: string) => page.getByRole('tab', { name, exact: true });
  await button('New presentation').click();
  await button('Add text').click();
  const field = page.getByRole('textbox', { name: 'Object text', exact: true });
  await field.fill('Budget');
  await button('Bold').click();
  await button('text: Budget').click();
  await button('text: Budget').press('Control+c');
  await button('Add slide').click();
  await tab('Layers').click();
  await button('Paste object').click();
  await expect(field).toHaveValue('Budget');
  await field.fill('Summary');
  await expect(button('Bold')).toHaveAttribute('aria-pressed', 'true');
  await button('Bold').click();
  await button('Paste formatting').click();
  await expect(button('Bold')).toHaveAttribute('aria-pressed', 'true');
  await button('Undo').click();
  await expect(button('Bold')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
  await page.reload();
  await expect(button('text: Budget')).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Slides', exact: true })
    .getByRole('button')
    .nth(1)
    .click();
  await expect(button('text: Summary')).toBeVisible();
  await tab('Layers').click();
  await expect(button('Paste object')).toBeDisabled();
});
