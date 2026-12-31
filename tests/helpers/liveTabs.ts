import { expect, test, type Page } from '@playwright/test';
import { calculated, cell, select } from '../sheets-helpers';

export async function pairTabs(page: Page) {
  const peer = await page.context().newPage();
  await peer.goto(page.url());
  for (const tab of [page, peer]) {
    await tab.bringToFront();
    const control = tab.getByRole('button', { name: 'Live tabs', exact: true });
    await control.click();
    await tab.getByRole('button', { name: 'Start syncing', exact: true }).click();
    await expect(control).toHaveAttribute('aria-pressed', 'true');
  }
  return peer;
}
export function liveWorkbookTest() {
  test('Live tabs recalculates a saved formula and keeps an independent pending cell', async ({
    page,
  }) => {
    test.setTimeout(90000);
    await page.goto('./sheets/');
    await page.getByRole('button', { name: 'Blank workbook', exact: true }).click();
    await calculated(page);
    await cell(page, 'A1', '5');
    const peer = await pairTabs(page);
    await calculated(peer);
    await select(peer, 'C1');
    const edit = peer.getByLabel('Cell value or formula');
    await edit.fill('=A1*2');
    await page.bringToFront();
    await cell(page, 'B1', '=A1+7');
    await peer.bringToFront();
    await expect(edit).toHaveValue('=A1*2');
    await edit.press('Enter');
    await expect(peer.getByRole('gridcell', { name: 'B1: 12', exact: true })).toBeVisible({
      timeout: 15000,
    });
    await page.bringToFront();
    await expect(page.getByRole('gridcell', { name: 'C1: 10', exact: true })).toBeVisible({
      timeout: 15000,
    });
    await cell(page, 'A1', '9');
    await peer.bringToFront();
    await expect(peer.getByRole('gridcell', { name: 'C1: 18', exact: true })).toBeVisible({
      timeout: 15000,
    });
    await expect(peer.getByRole('button', { name: 'Undo', exact: true }).first()).toBeDisabled();
    await peer.reload();
    await calculated(peer);
    await select(peer, 'C1');
    await expect(edit).toHaveValue('=A1*2');
  });
}
