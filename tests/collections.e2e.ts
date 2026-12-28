import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { unzipSync, strFromU8 } from 'fflate';
import { collectionsSmoke, nativeDraftSmoke } from './helpers/collections';
collectionsSmoke();
nativeDraftSmoke();
test('ZIP retains duplicate filenames and collection removal leaves originals intact', async ({
  page,
}) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await page.goto('/');
  await page.getByLabel('Choose files to open').setInputFiles(
    ['alpha', 'beta'].map((t) => ({
      name: 'memo.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(t),
    })),
  );
  await expect(page.locator('.file-name')).toHaveCount(2);
  await page.goto('/collections/');
  await expect(page.locator('.collection-table article')).toHaveCount(2);
  await page.getByLabel('Select results').check();
  await button('ZIP').click();
  const dl = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download ZIP/ }).click();
  const files = unzipSync(await readFile(await (await dl).path()));
  expect(
    Object.values(files)
      .map((f) => strFromU8(f))
      .sort(),
  ).toEqual(['alpha', 'beta']);
  await button('Close dialog').click();
  await button('Save selection').click();
  await page.getByLabel('Collection name').fill('Archive');
  await page.getByRole('dialog').getByRole('button', { name: 'New collection' }).click();
  await button('Delete collection').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete collection' }).click();
  await expect(page.getByLabel('Active collection').locator('option')).toHaveCount(1);
  await expect(page.locator('.collection-table article')).toHaveCount(2);
});
