import { test, expect, type Page } from '@playwright/test';
async function preview(page: Page, screen: string) {
  await page.evaluate(() => document.fonts.ready);
  const width = page.viewportSize()!.width;
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
    screen,
  ).toBeLessThanOrEqual(width);
  if (width === 1440 && process.env.SUITE_SCREENSHOTS) {
    for (const size of [768, 1024, 1920, 1440]) {
      await page.setViewportSize({ width: size, height: 900 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        screen + ' ' + size,
      ).toBeLessThanOrEqual(size);
    }
  }
  if (process.env.SUITE_SCREENSHOTS)
    await page.screenshot({
      path: 'docs/screenshots/suite-' + screen + '-' + width + '.png',
      scale: 'css',
    });
}
async function start(page: Page, name: string) {
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Open a workspace' })
    .getByRole('link', { name })
    .click();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
}
test('Quick launch opens all studios and keeps document controls reachable', async ({
  page,
}, info) => {
  test.setTimeout(90000);
  const mobile = info.project.name.startsWith('mobile');
  await page.setViewportSize({ width: mobile ? 360 : 1440, height: mobile ? 800 : 900 });
  await page.goto('/');
  await expect(page.locator('.suite-grid a')).toHaveCount(6);
  await preview(page, 'home');
  await start(page, 'Sheets');
  await preview(page, 'books');
  await page.getByRole('button', { name: 'Monthly budget' }).click();
  await expect(page.getByLabel('Calculation status')).toHaveText('Calculated');
  await preview(page, 'sheets');
  await page.getByRole('button', { name: 'Collapse ribbon' }).click();
  await expect(page.getByRole('button', { name: 'Bold', exact: true })).toBeHidden();
  await page.getByRole('button', { name: 'Show ribbon' }).click();
  await expect(page.getByRole('button', { name: 'Bold', exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Home', exact: true }).press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Data', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.getByRole('tab', { name: 'Home', exact: true }).click();
  await page.getByRole('button', { name: 'Appearance', exact: true }).click();
  const theme = page.getByRole('dialog', { name: 'Workspace appearance' });
  await theme.getByRole('button', { name: 'Dark', exact: true }).click();
  await theme.getByRole('button', { name: 'Close appearance' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await preview(page, 'dark');
  await start(page, 'Slides');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Project proposal', exact: true }).click();
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
  await preview(page, 'slides');
  await page.getByRole('button', { name: 'Appearance', exact: true }).click();
  await theme.getByRole('button', { name: 'Light', exact: true }).click();
  await theme.getByRole('button', { name: 'Close appearance' }).click();
  await start(page, 'OCR Studio');
  await expect(page.getByRole('button', { name: 'Import scans' })).toBeVisible();
  await preview(page, 'ocr');
  await page.getByText('Languages and processing', { exact: true }).click();
  await expect(page.getByLabel('English', { exact: true })).toBeChecked();
  await start(page, 'Converter');
  await preview(page, 'converter');
  await page.getByText('Supported conversion matrix and limitations', { exact: true }).click();
  await expect(page.locator('.converter-matrix table')).toBeVisible();
  await start(page, 'Writer');
  await page.goto('/');
  await expect(page.locator('.file-name').filter({ hasText: 'Monthly budget' })).toBeVisible();
  await preview(page, 'library');
  await expect(
    page
      .locator('.file-actions')
      .first()
      .getByRole('button', { name: /^Delete/ }),
  ).toBeInViewport();
});
test('PDF Studio opens a local PDF and reopens the same ID from recent PDFs', async ({
  page,
}, info) => {
  const mobile = info.project.name.startsWith('mobile');
  await page.setViewportSize({ width: mobile ? 360 : 1440, height: mobile ? 800 : 900 });
  await start(page, 'PDF Studio');
  await page.getByLabel('Import PDF').setInputFiles('fixtures/form-fields.pdf');
  await expect(page.locator('.pdf-viewport canvas').first()).toBeVisible();
  await expect
    .poll(async () =>
      page
        .locator('.pdf-viewport canvas')
        .first()
        .evaluate((node: HTMLCanvasElement) => {
          const pixels = node.getContext('2d')?.getImageData(0, 0, node.width, node.height).data;
          return pixels?.some((value, i) => i % 4 === 0 && value < 160 && pixels[i + 3] === 255);
        }),
    )
    .toBeTruthy();
  await expect(page.locator('.pdf-page [role=alert]')).toHaveCount(0);
  const url = page.url();
  expect(new URL(url).searchParams.get('id')).toBeTruthy();
  await preview(page, 'pdf');
  const sheet = page.locator('.pdf-viewport .pdf-page').first();
  const before = await sheet.evaluate((el) => el.clientWidth);
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await expect.poll(() => sheet.evaluate((el) => el.clientWidth)).toBeGreaterThan(before);
  await page.getByRole('button', { name: 'Reset zoom' }).click();
  await page.getByRole('button', { name: 'Page thumbnails', exact: true }).click();
  await expect(page.locator('.pdf-thumbnails')).toBeHidden();
  if (mobile)
    await expect.poll(() => sheet.evaluate((el) => el.clientWidth)).toBeGreaterThan(before);
  await page.getByRole('button', { name: 'All files', exact: true }).click();
  await page.locator('.suite-grid').getByRole('link', { name: 'PDF Studio' }).click();
  const library = page.locator('.pdf-library');
  await expect(library.getByRole('heading', { name: 'Recent PDFs' })).toBeVisible();
  const recent = library.getByRole('link', { name: /^form-fields\.pdf/ });
  await expect(recent).toHaveAttribute('href', new URL(url).pathname + new URL(url).search);
  await recent.click();
  await expect(page).toHaveURL(url);
  await expect(page.locator('.pdf-filename')).toHaveText('form-fields.pdf');
});
