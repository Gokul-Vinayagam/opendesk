import { readFile } from 'node:fs/promises';
import { test, expect, type Page } from '@playwright/test';
import { create, select } from './sheets-helpers';
test.setTimeout(90000);
const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click();
test('workbench fits a phone and saves an editable result from a local extension', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  await page.getByRole('link', { name: 'Workbench', exact: true }).click();
  await page.getByLabel('Source text').fill('Read\nRead\nCheck budget by Friday.');
  await page.getByLabel('Question or keywords').fill('budget');
  await click(page, 'Find passages');
  await expect(page.getByLabel('Result', { exact: true })).toHaveValue(/Check budget/);
  await page.getByRole('link', { name: 'Extensions' }).click();
  await click(page, 'Install locally');
  await click(page, 'Run Clean checklist');
  await expect(page.getByLabel('Result', { exact: true })).toHaveValue(
    '1. Read\n2. Check budget by Friday.',
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await click(page, 'Save a text copy');
  await expect(page.getByRole('link', { name: 'Open in Writer' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to files' }).click();
  await expect(page.locator('.file-name')).toContainText('Extension result.txt');
});
test('notes propagate between tabs, survive reopening and preserve a snapshot', async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  for (const p of [page, other]) {
    await p.goto('/?tools=notes');
    await click(p, 'Open room');
    await expect(p.getByLabel('New note', { exact: true })).toBeVisible();
  }
  await page.getByLabel('New note', { exact: true }).fill('First draft');
  await click(page, 'Post note');
  await click(other, 'Revise');
  await other.getByLabel('Revise note').fill('Second draft');
  await click(other, 'Save revision');
  await expect(page.locator('[aria-live="polite"] .item')).toContainText('Second draft');
  await page.reload();
  await click(page, 'Open room');
  await expect(page.locator('[aria-live="polite"] .item')).toContainText('Second draft');
  await click(page, 'Save snapshot');
  await expect(page.getByRole('link', { name: 'Open snapshot in Writer' })).toBeVisible();
  await other.close();
  await page.getByText('Transfer a room file', { exact: true }).click();
  const download = page.waitForEvent('download');
  await click(page, 'Download room history');
  const buffer = await readFile(await (await download).path());
  await click(page, 'Leave room');
  await page.getByRole('textbox', { name: 'Room', exact: true }).fill('Imported');
  await click(page, 'Open room');
  await page.getByText('Transfer a room file', { exact: true }).click();
  await page
    .getByLabel('Review room file')
    .setInputFiles({ name: 'room-notes.json', mimeType: 'application/json', buffer });
  await click(page, 'Merge 2 revisions');
  await expect(page.locator('[aria-live="polite"] .item')).toContainText('Second draft');
  await expect(page.locator('[aria-live="polite"] .item')).toHaveCount(1);
});
test('sheet script preview commits as a single undo step', async ({ page }) => {
  await create(page);
  await page.getByRole('tab', { name: 'Tools', exact: true }).click();
  await click(page, 'Python editor');
  await page.getByText('Example script', { exact: true }).click();
  await click(page, 'Use example in empty editor');
  await click(page, 'Preview script');
  await click(page, 'Apply script');
  await click(page, 'Close pane');
  await select(page, 'B5');
  await expect(page.getByLabel('Cell value or formula')).toHaveValue('25');
  await click(page, 'Undo');
  await select(page, 'B5');
  await expect(page.getByLabel('Cell value or formula')).toHaveValue('');
});
test('folder copies verify content, keep earlier versions and deduplicate imports', async ({
  page,
  browserName,
}) => {
  // Exercise the same sync logic with isolated storage. Ephemeral WebKit
  // sessions cannot open OPFS, so supply a directory adapter in that engine.
  await page.addInitScript((engine) => {
    const storage = new Map<string, File>();
    const handle = (name: string) => ({
      name,
      kind: 'file',
      getFile: async () => storage.get(name)!,
      createWritable: async () => {
        let pending: Blob | undefined;
        return {
          write: async (blob: Blob) => {
            pending = blob;
          },
          close: async () => {
            if (!pending) throw Error('Missing write');
            storage.set(name, new File([pending], name));
          },
          abort: async () => {
            pending = undefined;
          },
        };
      },
    });
    const folder = {
      name: 'OpenDesk-test',
      async *values() {
        for (const key of storage.keys()) yield handle(key);
      },
      async getFileHandle(name: string, options?: { create?: boolean }) {
        if (!storage.has(name)) {
          if (!options?.create) throw new DOMException('Not found', 'NotFoundError');
          storage.set(name, new File([], name));
        }
        return handle(name);
      },
    };
    Object.defineProperty(window, 'showDirectoryPicker', {
      value: async () => {
        if (engine === 'webkit') return folder;
        const root = await navigator.storage.getDirectory();
        return root.getDirectoryHandle('OpenDesk-test', { create: true });
      },
    });
  }, browserName);
  await page.goto('/?tools=sync');
  const input = page.getByLabel('Import from device');
  const upload = (s: string) =>
    input.setInputFiles({ name: 'scope.txt', buffer: Buffer.from(s), mimeType: 'text/plain' });
  await upload('first');
  await expect(page.getByText('Imported scope.txt as a separate copy.')).toBeVisible();
  const download = page.waitForEvent('download');
  await click(page, 'Download copy');
  const bytes = await readFile(await (await download).path());
  expect(bytes.toString()).toBe('first');
  await upload(bytes.toString());
  await expect(page.getByText(/same content is stored locally/)).toBeVisible();
  await expect(page.getByLabel('Local file').locator('option')).toHaveCount(2);
  await upload('second');
  await expect(page.getByLabel('Local file').locator('option')).toHaveCount(3);
  await click(page, 'Choose folder');
  await expect(page.getByText('0 files in OpenDesk-test')).toBeVisible();
  await click(page, 'Sync a copy');
  await expect(page.getByText(/Saved and verified scope.txt/)).toBeVisible();
  await click(page, 'Sync a copy');
  await expect(page.getByText(/The folder has this exact version/)).toBeVisible();
  await page.getByLabel('Local file').selectOption({ index: 2 });
  await click(page, 'Sync a copy');
  await expect(page.getByLabel('Folder file').locator('option')).toHaveCount(3);
  const auto = page.getByRole('checkbox', { name: /Automatically back up this file/ });
  await auto.check();
  await expect(page.getByText(/The folder has this exact version/)).toBeVisible();
  await click(page, 'Change folder');
  await expect(auto).not.toBeChecked();
  await page.getByText(/Include additional files/).click();
  await page.getByRole('checkbox', { name: 'scope.txt', exact: true }).check();
  const pair = page.getByRole('checkbox', { name: /Automatically back up 2 files/ });
  await pair.check();
  await expect(page.getByText(/Checked 2 files/)).toBeVisible();
  await pair.uncheck();
  await expect(page.getByRole('button', { name: 'Sync a copy' })).toBeEnabled();
  await page.getByLabel('Folder file').selectOption({ index: 1 });
  await click(page, 'Import a copy');
  await expect(page.getByText(/same content is stored locally/)).toBeVisible();
  await expect(page.getByLabel('Local file').locator('option')).toHaveCount(3);
});
