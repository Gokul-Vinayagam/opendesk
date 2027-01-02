import { expect, test, type Locator, type Page } from '@playwright/test';
import { calculated, cell } from '../sheets-helpers';

const live = (page: Page) => page.getByRole('button', { name: 'Live tabs', exact: true });
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Live tabs', exact: true });
const action = (box: Locator, name: string) => box.getByRole('button', { name, exact: true });
async function setup(page: Page) {
  await live(page).click();
  await dialog(page).getByText('Edit across devices', { exact: true }).click();
}
async function connect(slot: Locator, guest: Locator) {
  await action(slot, 'Create invitation').click();
  for (const [from, to] of [
    [slot, guest],
    [guest, slot],
  ]) {
    const code = from.getByLabel('Your connection code');
    await expect(code).toBeVisible({ timeout: 15000 });
    await to.getByLabel('Paste invitation or answer').fill(await code.inputValue());
    await action(to, 'Accept code and share').click();
  }
  for (const box of [slot, guest])
    await expect(box.getByText(/^Paired ·/)).toBeVisible({ timeout: 20000 });
}
async function check(page: Page, value: string) {
  await expect(page.getByRole('gridcell', { name: 'A1: ' + value, exact: true })).toBeVisible({
    timeout: 20000,
  });
}
export function groupEditingTest() {
  test('Host a workbook, forward guest changes, catch up a late join and remove a guest', async ({
    browser,
    page,
    browserName,
    baseURL,
  }) => {
    test.setTimeout(120000);
    const url = new URL('./sheets/', baseURL).href;
    async function blank(tab: Page) {
      await tab.goto(url);
      await tab.getByRole('button', { name: 'Blank workbook', exact: true }).click();
      await calculated(tab);
    }
    await blank(page);
    await cell(page, 'A1', '10');
    await setup(page);
    const home = dialog(page);
    if (!(await page.evaluate(() => typeof RTCPeerConnection !== 'undefined'))) {
      await expect(home.getByText('This browser only supports file transfer.')).toBeVisible();
      await expect(action(home, 'Host a group')).toHaveCount(0);
      return;
    }
    const download = page.waitForEvent('download');
    await action(home, 'Download starting copy').click();
    const path = await (await download).path();
    await action(home, 'Host a group').click();
    const slot = (n: number) => home.getByRole('group', { name: 'Guest ' + n, exact: true });
    const add = action(home, 'Add guest');
    for (let i = 2; i <= 5; i++) await add.click();
    await expect(add).toHaveCount(0);
    for (let i = 5; i >= 3; i--) await action(slot(i), 'Remove guest').click();
    await expect(add).toBeVisible();
    await expect(slot(1).getByLabel('Paste invitation or answer')).toHaveCount(0);
    if (browserName !== 'chromium') {
      await action(home, 'End device session').click();
      await setupAfterEnd(home);
      return;
    }
    const guests: Page[] = [];
    async function join(n: number) {
      const tab = await browser.newPage({ viewport: { width: 390, height: 844 } });
      guests.push(tab);
      await blank(tab);
      await setup(tab);
      const away = dialog(tab);
      const before = tab.url();
      await away.getByLabel('Load starting copy').setInputFiles(path);
      await away.getByRole('link', { name: 'Open saved copy' }).click();
      await expect(tab).not.toHaveURL(before);
      await calculated(tab);
      await check(tab, '10');
      await setup(tab);
      await action(away, 'Join a group').click();
      await expect(action(away, 'Create invitation')).toHaveCount(0);
      await connect(slot(n), away);
      for (const box of [away, home]) await action(box, 'Close').click();
      return tab;
    }
    try {
      const first = await join(1);
      await cell(first, 'A1', '12');
      await check(page, '12');
      await live(page).click();
      const late = await join(2);
      await check(late, '12');
      await cell(late, 'A1', '24');
      await check(first, '24');
      await check(page, '24');
      await live(page).click();
      await action(slot(1), 'Remove guest').click();
      await action(home, 'Close').click();
      await live(first).click();
      await expect(dialog(first).getByText('Disconnected', { exact: true })).toBeVisible({
        timeout: 15000,
      });
      await action(dialog(first), 'Close').click();
      await cell(page, 'A1', '36');
      await check(late, '36');
      await check(first, '24');
      await expect(late.getByLabel('Workbook save status')).toHaveText('Saved');
      await late.reload();
      await calculated(late);
      await check(late, '36');
    } finally {
      await Promise.all(guests.map((tab) => tab.close()));
    }
  });
}
async function setupAfterEnd(home: Locator) {
  await home.getByText('Edit across devices', { exact: true }).click();
  await action(home, 'Join a group').click();
  await expect(action(home, 'Create invitation')).toHaveCount(0);
  await expect(home.getByLabel('Paste invitation or answer')).toBeVisible();
  await action(home, 'End device session').click();
}
