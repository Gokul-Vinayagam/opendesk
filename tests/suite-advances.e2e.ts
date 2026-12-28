import { test, expect } from '@playwright/test';
test('restores from the bin after reload and opens two independent document panes', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByLabel('Choose files to open').setInputFiles(
    ['red', 'blue'].map((name) => ({
      name: name + '.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(name),
    })),
  );
  const red = page.locator('.file-name').filter({ hasText: 'red.txt' });
  await expect(red).toBeVisible();
  await page.getByRole('button', { name: 'Delete red.txt' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete file' }).click();
  await expect(red).toHaveCount(0);
  await page.goto('/?tools=recovery');
  await page.reload();
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await expect(page.getByText('Restored to All files.')).toBeVisible();
  await page.getByRole('link', { name: 'Split view' }).click();
  for (const name of ['red', 'blue']) {
    await page.getByLabel('Open a file in a tab').selectOption({ label: name + '.txt' });
    const editor = page
      .frameLocator('iframe[title="' + name + '.txt"]')
      .getByLabel('Document content');
    await expect(editor).toHaveValue(name);
    await editor.fill(name + ' copy');
  }
  await expect(
    page.frameLocator('iframe[title="red.txt"]').getByLabel('Document content'),
  ).toHaveValue('red copy');
  await page.getByRole('button', { name: 'Single pane' }).click();
  await expect(page.locator('iframe:visible')).toHaveCount(1);
  await page.getByRole('button', { name: 'red.txt', exact: true }).click();
  await expect(page.locator('iframe[title="red.txt"]')).toBeVisible();
});
test('Tamil and Hindi workspace preferences persist and English can be restored', async ({
  page,
}) => {
  await page.goto('/settings');
  const locale = page.getByLabel('Workspace language');
  for (const [code, name] of [
    ['ta', 'அமைப்புகள்'],
    ['hi', 'सेटिंग्स'],
    ['en', 'Settings'],
  ]) {
    await locale.selectOption(code);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
    await page.reload();
    await expect(locale).toHaveValue(code);
  }
});
