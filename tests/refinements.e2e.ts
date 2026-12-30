import { test, expect } from '@playwright/test';
test('edits with page view on and keeps the content after switching back', async ({ page }) => {
  await page.goto('/writer/');
  await page.getByRole('button', { name: 'Blank document', exact: true }).click();
  const body = page.getByRole('textbox', { name: 'Document content' });
  await expect(body).toBeVisible();
  const mode = page.getByRole('button', { name: 'Page view', exact: true });
  await mode.click();
  await expect(page.getByLabel('Go to document page')).toBeVisible();
  await body.fill('Workshop notes');
  await mode.click();
  await expect(body).toHaveText('Workshop notes');
  await expect(page.getByLabel('Go to document page')).toHaveCount(0);
});
test('returns attributed local results across two files and previews a draft import', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByLabel('Choose files to open').setInputFiles(
    ['River', 'Hill'].map((name) => ({
      name: name + '.txt',
      buffer: Buffer.from(name + ' project decision.'),
      mimeType: 'text/plain',
    })),
  );
  await expect(page.locator('.file-name')).toHaveCount(2);
  await page.goto('/?tools=assist');
  const panel = page
    .locator('details')
    .filter({ has: page.getByText('Research across files', { exact: true }) });
  await panel.locator('summary').click();
  for (const name of ['Hill.txt', 'River.txt']) await panel.getByRole('checkbox', { name }).check();
  await panel.getByLabel('Research keywords').fill('decision');
  await panel.getByRole('button', { name: 'Review sources' }).click();
  await expect(panel.locator('article pre')).toHaveCount(2);
  await expect(panel).toContainText('[1] Hill project decision.');
  await expect(panel).toContainText('[1] River project decision.');
  await panel.getByText('Review source passages', { exact: true }).click();
  await panel.getByLabel(/^Note for 1-/).fill('Review this decision');
  await panel.getByRole('checkbox', { name: /^Include 2-/ }).uncheck();
  await panel.getByRole('button', { name: 'Save selected passages · Writer' }).click();
  const link = panel.getByRole('link', { name: 'Open research notes' });
  await expect(link).toBeVisible();
  await page.goto((await link.getAttribute('href'))!);
  const content = page.getByRole('textbox', { name: 'Document content' });
  await expect(content).toContainText('Note · Review this decision');
  await expect(content).toContainText('project decision.');
  expect((await content.innerText()).match(/project decision\./g)).toHaveLength(1);
  await page.goto('/?tools=draft');
  await page.getByRole('button', { name: 'Open shared draft' }).click();
  await page.getByText('Bring a document into this draft').click();
  const source = page.getByLabel('Draft source');
  await expect(source.locator('option')).toHaveCount(4);
  await source.selectOption({ label: 'River.txt' });
  await expect(page.getByLabel('Preview before sharing')).toHaveValue('River project decision.');
  await expect(page.getByLabel('Shared text')).toHaveValue('');
  await page.getByRole('button', { name: 'Append and share text' }).click();
  await expect(page.getByLabel('Shared text')).toHaveValue('River project decision.');
});
