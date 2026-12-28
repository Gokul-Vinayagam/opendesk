import { test, expect } from '@playwright/test';
test('shared drafts converge across two local tabs and persist a Writer source', async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  for (const [i, p] of [page, other].entries()) {
    await p.goto('/?tools=draft');
    await p.getByLabel('Display name').fill(i ? 'Kai' : 'Tara');
    await p.getByRole('button', { name: 'Open shared draft' }).click();
    await expect(p.getByLabel('Shared text')).toBeEnabled();
  }
  await page.getByLabel('Shared text').fill('One');
  await expect(other.getByLabel('Shared text')).toHaveValue('One');
  await other.getByLabel('Shared text').fill('One and two');
  await expect(page.getByLabel('Shared text')).toHaveValue('One and two');
  await other.close();
  await page.reload();
  await page.getByRole('button', { name: 'Open shared draft' }).click();
  await expect(page.getByLabel('Shared text')).toHaveValue('One and two');
  await page.getByRole('button', { name: 'Save a text copy' }).click();
  await expect(page.getByRole('link', { name: 'Open in Writer' })).toBeVisible();
});
test('offline brief, local glossary and safe multi-file text automation', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Choose files to open').setInputFiles(
    ['Alpha', 'Beta'].map((name) => ({
      name: name + '.txt',
      buffer: Buffer.from(name + '\n' + name),
      mimeType: 'text/plain',
    })),
  );
  await expect(page.locator('.file-name')).toHaveCount(2);
  await page.getByRole('link', { name: 'Workbench', exact: true }).click();
  await page.getByLabel('Source text').fill('Budget approved. Next meeting.');
  await page.getByRole('button', { name: 'Prepare brief' }).click();
  const result = page.getByLabel('Result', { exact: true });
  await expect(result).toHaveValue(/Decisions/);
  await page.getByText('Offline office glossary', { exact: true }).click();
  await page.getByRole('button', { name: 'Apply glossary' }).click();
  await expect(result).toHaveValue(/கூட்டம்/);
  await page.getByRole('link', { name: 'Extensions', exact: true }).click();
  await page.getByText('Run recipe on multiple files', { exact: true }).click();
  for (const name of ['Alpha.txt', 'Beta.txt']) await page.getByRole('checkbox', { name }).check();
  await page.getByRole('button', { name: 'Prepare text copies' }).click();
  await page.getByRole('button', { name: 'Save prepared copies' }).click();
  await expect(page.getByText('Saved 2 copies in All files.')).toBeVisible();
  await page.getByRole('link', { name: 'Back to files' }).click();
  await expect(page.locator('.file-name')).toHaveCount(4);
});
