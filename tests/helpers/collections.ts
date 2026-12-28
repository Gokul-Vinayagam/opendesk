import { test, expect } from '@playwright/test';
export function collectionsSmoke() {
  test('Search, collect, reload, compare and send an edited draft to Writer', async ({ page }) => {
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await page.goto('./');
    await page.getByLabel('Choose files to open').setInputFiles(
      ['Monday', 'Friday'].map((day) => ({
        name: day + '.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Team budget\nDue ' + day),
      })),
    );
    await expect(page.locator('.file-name')).toHaveCount(2);
    await page.getByPlaceholder('Search files...').fill('team budget');
    await page.getByRole('link', { name: 'Search inside files in Collections' }).click();
    await expect(page.locator('.excerpt mark')).toHaveCount(2);
    await page.getByRole('checkbox', { name: 'Select results' }).check();
    await button('Save selection').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Collection name').fill('Team planning');
    await dialog.getByRole('button', { name: 'New collection' }).click();
    await expect(page.getByLabel('Active collection').locator('option:checked')).toHaveText(
      'Team planning',
    );
    await page.reload();
    await expect(page.locator('.collection-table article')).toHaveCount(2);
    await page.getByLabel('Select Monday.txt').check();
    await page.getByLabel('Select Friday.txt').check();
    await button('Compare text').click();
    await expect(dialog.locator('[data-change=add]')).toContainText('Friday');
    await button('Swap order').click();
    await expect(dialog.locator('[data-change=add]')).toContainText('Monday');
    await button('Close dialog').click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await button('Create draft').click();
    await dialog.locator('summary').first().click();
    await dialog.getByLabel('Passages').first().fill('Reviewed forecast');
    await button('Create Writer brief').click();
    await expect(page.getByRole('textbox', { name: 'Document content' })).toContainText(
      'Reviewed forecast',
    );
  });
}
