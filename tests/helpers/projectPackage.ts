import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { calculated } from '../sheets-helpers';
export function packageTest() {
  test('Transfer a protected workbook and recover its linked file under new IDs', async ({
    page,
  }) => {
    test.setTimeout(90000);
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const attachments = async () => {
      await page.getByRole('tab', { name: 'Insert', exact: true }).click();
      await button('Attachments').click();
    };
    await page.goto('./sheets/');
    await button('Blank workbook').click();
    await calculated(page);
    const original = page.url();
    await attachments();
    await page.getByLabel('Attach document', { exact: true }).setInputFiles({
      name: 'brief.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('Project attachment'),
    });
    await expect(button('Download brief.txt')).toBeEnabled();
    await expect(page.getByLabel('Workbook save status')).toHaveText('Saved');
    await button('Close pane').click();
    await button('Live tabs').click();
    const dialog = page.getByRole('dialog', { name: 'Live tabs' });
    await dialog.getByText('Edit across devices', { exact: true }).click();
    await dialog.getByText('Protected package', { exact: true }).click();
    const pass = dialog.getByLabel('Package passphrase', { exact: true });
    const key = 'transfer test data';
    await pass.fill(key);
    await button('Review files to send').click();
    await expect(dialog.getByRole('listitem').filter({ hasText: 'brief.txt' })).toBeVisible();
    await dialog.getByLabel('Confirm package passphrase', { exact: true }).fill(key);
    const pending = page.waitForEvent('download');
    await button('Download protected package').click();
    const pkg = await pending;
    expect(pkg.suggestedFilename()).toMatch(/\.odpack$/);
    const bytes = await readFile(await pkg.path());
    expect(bytes.subarray(0, 4).toString()).toBe('ODP1');
    expect(bytes.includes(Buffer.from('Project attachment'))).toBe(false);
    await expect(pass).toHaveValue('');
    await pass.fill(key);
    await dialog.getByLabel('Inspect received package').setInputFiles({
      name: 'sample.odpack',
      mimeType: 'application/octet-stream',
      buffer: bytes,
    });
    await button('Save independent copies').click();
    await dialog.getByRole('link', { name: 'Open saved copy' }).click();
    await expect(page).not.toHaveURL(original);
    await calculated(page);
    await attachments();
    const received = page.waitForEvent('download');
    await button('Download brief.txt').click();
    expect((await readFile(await (await received).path())).toString()).toBe('Project attachment');
  });
}
