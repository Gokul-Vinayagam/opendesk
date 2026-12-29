import { test, expect } from '@playwright/test';
import { create, cell, calculated, select } from './sheets-helpers';
test('two tabs can resolve a cell conflict and reopen a combined workbook', async ({
  page,
  context,
}) => {
  test.setTimeout(90000);
  await create(page);
  const url = page.url(),
    peer = await context.newPage();
  await peer.goto(url);
  await calculated(peer);
  await page.bringToFront();
  await cell(page, 'A1', 'Original edit');
  await cell(page, 'B1', 'Keep this');
  await peer.bringToFront();
  await cell(peer, 'A1', 'Second edit');
  await expect(peer.getByText('Saved a conflict copy', { exact: true })).toBeVisible();
  await peer.getByRole('button', { name: 'Compare versions', exact: true }).click();
  const dialog = peer.getByRole('dialog', { name: 'Compare versions' });
  const save = dialog.getByRole('button', { name: 'Save combined copy' });
  await expect(save).toBeDisabled();
  await dialog.getByRole('radio', { name: /My copy/ }).check();
  await save.click();
  await dialog.getByRole('link', { name: 'Open combined copy' }).click();
  await expect(peer).not.toHaveURL(url);
  await calculated(peer);
  await select(peer, 'A1');
  await expect(peer.getByLabel('Cell value or formula')).toHaveValue('Second edit');
  await select(peer, 'B1');
  await expect(peer.getByLabel('Cell value or formula')).toHaveValue('Keep this');
  await peer.goto(url);
  await calculated(peer);
  await select(peer, 'A1');
  await expect(peer.getByLabel('Cell value or formula')).toHaveValue('Original edit');
});
