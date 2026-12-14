import { expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';
export async function files(
  page: Page,
  inputs: { name: string; buffer: Buffer; target: string }[],
) {
  await page.goto('/convert/');
  await page
    .getByLabel('Choose files to convert')
    .setInputFiles(
      inputs.map((f) => ({ name: f.name, mimeType: 'application/octet-stream', buffer: f.buffer })),
    );
  for (const f of inputs)
    await page.getByLabel('Output for ' + f.name, { exact: true }).selectOption(f.target);
}
export async function finish(page: Page, count: number) {
  await page.getByRole('button', { name: 'Convert queue', exact: true }).click();
  await expect(page.locator('.converter-status.queued,.converter-status.working')).toHaveCount(0, {
    timeout: 120000,
  });
  expect(await page.getByRole('alert').allTextContents()).toEqual([]);
  await expect(page.locator('.converter-status.done')).toHaveCount(count);
}
export async function bulk(page: Page) {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download all as ZIP' }).click();
  return unzipSync(new Uint8Array(await readFile(await (await pending).path())));
}
