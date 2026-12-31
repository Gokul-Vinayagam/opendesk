import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { unzipSync, strFromU8 } from 'fflate';
import { defaultSetup } from '../src/features/writer/model';
test.setTimeout(75000);
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
async function join(p: Page, author: string) {
  await p.goto('/?tools=draft');
  await p.getByLabel('Display name').fill(author);
  await button(p, 'Open shared draft').click();
  const box = p.getByLabel('Shared text', { exact: true });
  await expect(box).toBeEnabled();
  return box;
}
test('two writers share formatting, undo one style and download a DOCX after reload', async ({
  page,
  context,
}) => {
  const second = await context.newPage();
  const a = await join(page, 'Ira'),
    b = await join(second, 'Jay');
  await a.fill('Blue bus');
  await expect(b).toHaveValue('Blue bus');
  await button(page, 'Select all text').click();
  await button(page, 'Bold').click();
  const proof = (p: Page) => p.getByRole('region', { name: 'Formatted preview' });
  await expect(proof(second).locator('strong')).toHaveText('Blue bus');
  await button(second, 'Select all text').click();
  await button(second, 'Italic').click();
  await expect(proof(page).locator('em strong')).toHaveText('Blue bus');
  await page.getByText('Draft history', { exact: true }).click();
  await button(page, 'Preview edit').click();
  await button(page, 'Undo this edit').click();
  await expect(proof(second).locator('em')).toHaveCount(0);
  await expect(proof(second).locator('strong')).toHaveText('Blue bus');
  await second.close();
  await join(page, 'Ira');
  await expect(proof(page).locator('strong')).toHaveText('Blue bus');
  await page.getByText('Export formatted draft', { exact: true }).click();
  await page.getByLabel('Draft output format').selectOption('DOCX');
  await button(page, 'Save formatted snapshot').click();
  const download = page.waitForEvent('download');
  await button(page, 'Download snapshot').click({ timeout: 20000 });
  const zip = unzipSync(await readFile(await (await download).path()));
  const xml = strFromU8(zip['word/document.xml']);
  expect(xml).toContain('Blue bus');
  expect(xml).toMatch(/<w:b[ />]/);
});
test('preview local selection changes, invalidate on edits and only share on apply', async ({
  page,
}) => {
  const draft = await join(page, 'Tara');
  await draft.fill('We was ready.');
  await page.getByText('Draft selection tools', { exact: true }).click();
  await button(page, 'Select all text').click();
  await button(page, 'Preview selection').click();
  await expect(page.getByLabel('Proposed result', { exact: true })).toHaveValue('We were ready.');
  await expect(draft).toHaveValue('We was ready.');
  await draft.fill('We was ready now.');
  await expect(button(page, 'Replace selected text')).toHaveCount(0);
  await button(page, 'Select all text').click();
  await button(page, 'Preview selection').click();
  await button(page, 'Replace selected text').click();
  await expect(draft).toHaveValue('We were ready now.');
});
test('formatted input is previewed before sharing and can be saved as a new Writer document', async ({
  page,
}) => {
  await page.goto('/');
  const raw = {
    version: 1,
    name: 'Memo',
    id: 'sample',
    setup: defaultSetup,
    body: {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Agenda' }] },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Report', marks: [{ type: 'bold' }] }],
        },
      ],
    },
  };
  await page.getByLabel('Choose files to open').setInputFiles([
    {
      name: 'Memo.opendoc',
      mimeType: 'application/x-opendesk-writer+json',
      buffer: Buffer.from(JSON.stringify(raw)),
    },
    { name: 'extra.txt', mimeType: 'text/plain', buffer: Buffer.from('Other') },
  ]);
  await expect(page.locator('.file-name')).toHaveCount(2);
  const draft = await join(page, 'Tara');
  await page.getByText('Bring a document into this draft', { exact: true }).click();
  await page.getByLabel('Draft source').selectOption({ label: 'Memo.opendoc' });
  await page.getByRole('checkbox', { name: 'Preview with formatting' }).check();
  await expect(
    page.getByRole('region', { name: 'Preview with formatting' }).locator('strong'),
  ).toHaveText('Report');
  await expect(draft).toHaveValue('');
  await button(page, 'Append formatted text').click();
  await expect(draft).toHaveValue('Agenda\nReport');
  await expect(
    page.getByRole('region', { name: 'Formatted preview' }).getByRole('heading'),
  ).toHaveText('Agenda');
  await page.getByText('Export formatted draft', { exact: true }).click();
  await button(page, 'Save formatted snapshot').click();
  await expect(page.getByRole('link', { name: 'Shared draft.opendoc' })).toBeVisible();
});
