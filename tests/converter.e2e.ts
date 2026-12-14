import { test, expect } from '@playwright/test';
import { files, finish } from './converter-helpers';
test.setTimeout(180000);
test.use({ actionTimeout: 15000 });
import { PDFDocument } from 'pdf-lib';
import { readFile, mkdir } from 'node:fs/promises';
import { phrase } from './converter-fixtures';
test('cancellation, retry, malformed input, limits, offline and responsive file-manager integration', async ({
  page,
  context,
}, info) => {
  const pdf = await PDFDocument.create();
  for (let i = 0; i < 25; i++) pdf.addPage([600, 800]);
  await files(page, [{ name: 'cancel.pdf', buffer: Buffer.from(await pdf.save()), target: 'png' }]);
  await page.getByRole('button', { name: 'Convert queue', exact: true }).click();
  await page.getByRole('button', { name: 'Cancel processing' }).click();
  await expect(page.locator('.converter-status.cancelled')).toHaveCount(1);
  await page.getByLabel('Output for cancel.pdf').selectOption('zip');
  await finish(page, 1);
  await files(page, [{ name: 'broken.docx', buffer: Buffer.from('broken'), target: 'pdf' }]);
  await page.getByRole('button', { name: 'Convert queue', exact: true }).click();
  await expect(page.locator('.converter-status.failed')).toHaveCount(1);
  await page.getByLabel('Output for broken.docx').selectOption('zip');
  await finish(page, 1);
  await files(page, [{ name: 'huge.txt', buffer: Buffer.alloc(30_000_001, 65), target: 'txt' }]);
  await page.getByRole('button', { name: 'Convert queue', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('30 MB');
  await files(page, [{ name: 'offline.txt', buffer: Buffer.from(phrase), target: 'docx' }]);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await finish(page, 1);
  await page.reload();
  await expect(page.locator('.converter-history>div')).toHaveCount(3);
  await context.setOffline(false);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await mkdir('docs/screenshots', { recursive: true });
  await page.screenshot({
    path: `docs/screenshots/converter-${info.project.name}.png`,
    fullPage: true,
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: /^offline-converted.docx/ })).toBeVisible();
});

test('file-manager conversion preserves its source and batch names', async ({ page }, info) => {
  await page.goto('/');
  await page
    .getByLabel('Choose files to open')
    .setInputFiles({ name: 'original.txt', mimeType: 'text/plain', buffer: Buffer.from(phrase) });
  await page.getByRole('link', { name: 'Convert original.txt', exact: true }).click();
  await page.getByLabel('Output for original.txt').selectOption('html');
  await page.getByText('Settings, presets and batch names', { exact: true }).click();
  await page.getByLabel('Output name template', { exact: true }).fill('{name}-{index}-{format}');
  await page.getByLabel('Batch name prefix', { exact: true }).fill('batch-');
  await finish(page, 1);
  await expect(page.getByText('batch-original-1-html.html', { exact: true })).toBeVisible();
  await page.screenshot({
    path: `docs/screenshots/converter-${info.project.name}.png`,
    fullPage: true,
  });
  await page.goto('/');
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download original.txt', exact: true }).click();
  expect((await readFile(await (await pending).path())).toString()).toBe(phrase);
});
