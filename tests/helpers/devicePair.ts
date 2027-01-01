import { expect, test, type Page } from '@playwright/test';
import { calculated, cell } from '../sheets-helpers';

async function open(page: Page) {
  await page.getByRole('button', { name: 'Live tabs', exact: true }).click();
  const box = page.getByRole('dialog', { name: 'Live tabs', exact: true });
  await box.getByText('Edit across devices', { exact: true }).click();
  return box;
}

export function devicePairTest() {
  test('Exchange a native workbook across separate profiles', async ({
    browser,
    page,
    browserName,
    baseURL,
  }) => {
    test.setTimeout(95000);
    const peer = await browser.newPage({
      viewport: { width: 390, height: 844 },
      acceptDownloads: true,
    });
    const url = new URL('./sheets/', baseURL).href;
    try {
      for (const tab of [page, peer]) {
        await tab.goto(url);
        await tab.getByRole('button', { name: 'Blank workbook', exact: true }).click();
        await calculated(tab);
      }
      await cell(page, 'A1', '11');
      const home = await open(page);
      const download = page.waitForEvent('download');
      await home.getByRole('button', { name: 'Download starting copy' }).click();
      const file = await download;
      expect(file.suggestedFilename()).toMatch(/\.opensheet$/);
      const away = await open(peer);
      const previous = peer.url();
      await away.getByLabel('Load starting copy').setInputFiles(await file.path());
      await away.getByRole('link', { name: 'Open saved copy' }).click();
      await expect(peer).not.toHaveURL(previous);
      await calculated(peer);
      await expect(peer.getByRole('gridcell', { name: 'A1: 11', exact: true })).toBeVisible();
      if (browserName !== 'chromium') return;
      await open(peer);
      for (const box of [home, away])
        await box.getByRole('button', { name: 'Set up pairing' }).click();
      await home.getByRole('button', { name: 'Create invitation' }).click();
      for (const [from, to] of [
        [home, away],
        [away, home],
      ]) {
        const output = from.getByLabel('Your connection code');
        await expect(output).toBeVisible({ timeout: 15000 });
        await to.getByLabel('Paste invitation or answer').fill(await output.inputValue());
        await to.getByRole('button', { name: 'Accept code and share' }).click();
      }
      for (const box of [home, away]) {
        await expect(box.getByText(/^Paired ·/)).toBeVisible({ timeout: 20000 });
        await box.getByRole('button', { name: 'Close', exact: true }).click();
      }
      await cell(page, 'B1', '=A1*2');
      await expect(peer.getByRole('gridcell', { name: 'B1: 22', exact: true })).toBeVisible({
        timeout: 15000,
      });
      await cell(peer, 'A1', '15');
      await expect(page.getByRole('gridcell', { name: 'B1: 30', exact: true })).toBeVisible({
        timeout: 15000,
      });
      await page.getByRole('button', { name: 'Live tabs', exact: true }).click();
      await home.getByRole('button', { name: 'End device session' }).click();
      await peer.getByRole('button', { name: 'Live tabs', exact: true }).click();
      await expect(away.getByText('Disconnected', { exact: true })).toBeVisible({ timeout: 12000 });
      await page.reload();
      await calculated(page);
      await expect(page.getByRole('gridcell', { name: 'B1: 30', exact: true })).toBeVisible();
    } finally {
      await peer.close();
    }
  });
}
