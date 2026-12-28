import { expect, test } from '@playwright/test';

export function workspaceReleaseTests() {
  test('All six start screens fit and load without the office editor bundles', async ({ page }) => {
    const editors: string[] = [];
    page.on('request', (req) => {
      if (/\/(WriterEditor|SheetEditor|DeckEditor|echarts)-[\w-]+\.js/.test(req.url()))
        editors.push(req.url());
    });
    for (const [route, name] of [
      ['writer', 'Writer'],
      ['sheets', 'Sheets'],
      ['slides', 'Slides'],
      ['pdf', 'PDF Studio'],
      ['ocr', 'OCR Studio'],
      ['convert', 'Converter'],
    ]) {
      expect((await page.goto('./' + route + '/'))?.status()).toBe(200);
      await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        name,
      ).toBe(true);
    }
    expect(editors).toEqual([]);
  });
  test('Writer import actions stay readable and separate in every theme', async ({ page }) => {
    await page.goto('./writer/');
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await page.getByLabel('Import Writer document').setInputFiles({
      name: 'Quarterly-review-' + 'a'.repeat(60) + '.html',
      mimeType: 'text/html',
      buffer: Buffer.from('<p>Import verification</p>'),
    });
    await expect(page.getByRole('heading', { name: 'Import ready' })).toBeVisible();
    const actions = page.locator('.review-actions button');
    const mobile = page.viewportSize()!.width <= 540;
    for (const theme of ['Light', 'AMOLED', 'High contrast', 'Dark']) {
      await button('Appearance').click();
      await button(theme).click();
      await button('Close appearance').click();
      const bounds = await actions.evaluateAll((buttons) =>
        buttons.map((b) => {
          const { x, y, right, bottom, height } = b.getBoundingClientRect();
          const style = getComputedStyle(b);
          const ctx = document.createElement('canvas').getContext('2d')!;
          const luminance = (color: string) => {
            ctx.fillStyle = color;
            ctx.fillRect(0, 0, 1, 1);
            const [r, g, blue] = Array.from(ctx.getImageData(0, 0, 1, 1).data)
              .map((c) => c / 255)
              .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
            return 0.2126 * r + 0.7152 * g + 0.0722 * blue;
          };
          const a = luminance(style.color),
            c = luminance(style.backgroundColor);
          return {
            x,
            y,
            right,
            bottom,
            height,
            visible: x >= 0 && right <= innerWidth,
            contrast: (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05),
          };
        }),
      );
      expect(bounds).toHaveLength(2);
      for (const b of bounds) {
        expect(b.visible, theme).toBe(true);
        expect(b.contrast, theme).toBeGreaterThanOrEqual(4.5);
        expect(b.height).toBeGreaterThanOrEqual(44);
      }
      const [a, b] = bounds;
      expect(
        mobile ? b.y - a.bottom : Math.max(b.y - a.bottom, b.x - a.right),
      ).toBeGreaterThanOrEqual(8);
    }
    await button('Dismiss import').click();
    await expect(button('Import document')).toBeFocused();
    await expect(actions).toHaveCount(0);
  });
}
