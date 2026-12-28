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

export function nativeDraftSmoke() {
  test('Generated trackers and decks open in their native editors after a reload', async ({
    page,
  }) => {
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await page.goto('./');
    await page.getByLabel('Choose files to open').setInputFiles({
      name: 'Milestones.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('Action by Monday. Confirm the handover.'),
    });
    await expect(page.locator('.file-name')).toHaveCount(1);
    for (const name of ['Sheets tracker', 'Slides deck']) {
      await page.goto('./collections/');
      await page.getByLabel('Select Milestones.txt', { exact: true }).check();
      await button('Create draft').click();
      await button(name).click();
      await button('Create ' + name).click();
      const saved =
        name === 'Sheets tracker'
          ? page.getByLabel('Calculation status')
          : page.getByLabel('Presentation save status');
      const status = name === 'Sheets tracker' ? 'Calculated' : 'Saved';
      await expect(saved).toHaveText(status);
      await page.reload();
      await expect(saved).toHaveText(status);
      if (name === 'Sheets tracker')
        await expect(
          page.getByRole('gridcell', { name: 'A2: Milestones.txt', exact: true }),
        ).toBeVisible();
    }
  });
}
