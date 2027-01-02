import { expect, test } from '@playwright/test';
import { read } from 'xlsx';
import { Document, Packer, Paragraph } from 'docx';
import { readFile } from 'node:fs/promises';
export function linkedOfficeTests() {
  test('Link a Word package and recover an incoming change using a simulated system picker', async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(75000);
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const name = 'Minutes.docx';
    const doc = (value: string) =>
      Packer.toBuffer(new Document({ sections: [{ children: [new Paragraph(value)] }] }));
    const [original, incoming] = await Promise.all([
      doc('Original meeting notes'),
      doc('Revised meeting notes'),
    ]);
    await page.addInitScript(
      ({ name }) => {
        let saved = new File([], name);
        const handle = {
          name,
          getFile: async () => saved,
          createWritable: async () => {
            let staged: Blob;
            return {
              write: async (blob: Blob) => {
                staged = blob;
              },
              close: async () => {
                saved = new File([staged], name);
              },
              abort: async () => {},
            };
          },
        };
        Object.defineProperty(window, 'showSaveFilePicker', {
          configurable: true,
          value: async () => handle,
        });
        window.addEventListener('device-copy', (event) => {
          saved = new File([Uint8Array.from((event as CustomEvent<number[]>).detail)], name);
        });
      },
      { name },
    );
    await page.goto(new URL('./?tools=sync', baseURL).href);
    await page.getByText('Review multiple files', { exact: true }).click();
    await page.getByLabel('Choose files to compare').setInputFiles({
      name,
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: original,
    });
    await button('Select only new files').click();
    await button('Save selected copies (1)').click();
    const select = page.getByRole('combobox', { name: 'Local file', exact: true });
    await expect(select.locator('option').filter({ hasText: name })).toHaveCount(1);
    await select.selectOption({ index: 1 });
    await button('Save as on device').click();
    await expect(button('Start two-way sync')).toBeVisible();
    await page.evaluate((bytes) => {
      window.dispatchEvent(new CustomEvent('device-copy', { detail: bytes }));
    }, Array.from(incoming));
    await button('Check now').click();
    await expect(button('Update workspace file')).toBeVisible();
    page.once('dialog', (dialog) => dialog.accept());
    await button('Update workspace file').click();
    await expect(page.getByText(/Updated\. Find the previous version in Recovery/)).toBeVisible({
      timeout: 20000,
    });
    const download = page.waitForEvent('download');
    await button('Download copy').click();
    expect((await readFile(await (await download).path())).equals(incoming)).toBe(true);
  });
  test('Reuse column rules and export flagged rows without editing the shared table', async ({
    page,
    baseURL,
  }) => {
    await page.goto(new URL('./?tools=draft', baseURL).href);
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await button('Open shared draft').click();
    const input = 'ID\tDate\nA\t2024-02-29\nB\t2025-02-29';
    await page.getByLabel('Shared text').fill(input);
    for (const name of ['Shared table', 'Filter export rows', 'Check rows before export'])
      await page.getByText(name, { exact: true }).click();
    await page.getByText(/^Column checks \(/).click();
    await page.getByRole('combobox', { name: 'Column to check' }).selectOption('1');
    await page.getByRole('combobox', { name: 'Check type' }).selectOption('date');
    await button('Add check').click();
    await expect(page.getByText(/1 of 1 flagged rows/)).toBeVisible();
    const pending = page.waitForEvent('download');
    await button('Download checks').click();
    const data = await readFile(await (await pending).path());
    expect(data.toString()).not.toContain('2025-02-29');
    await button('Remove check 1').click();
    await expect(page.getByText(/0 of 0 flagged rows/)).toBeVisible();
    await page
      .getByLabel('Load checks', { exact: true })
      .setInputFiles({ name: 'Table.checks.json', mimeType: 'application/json', buffer: data });
    const csv = page.waitForEvent('download');
    await button('Download flagged rows').click();
    const report = await readFile(await (await csv).path(), 'utf8');
    expect(report).toContain('2025-02-29');
    expect(report).not.toContain('2024-02-29');
    await page.getByText('Separate checked rows', { exact: true }).click();
    await page.getByLabel('Search flagged rows').fill('no matching row');
    for (const [label, yes, no] of [
      ['passing', '2024-02-29', '2025-02-29'],
      ['excluded', '2025-02-29', '2024-02-29'],
    ]) {
      const file = page.waitForEvent('download');
      await button('Download ' + label + ' rows').click();
      const contents = await readFile(await (await file).path(), 'utf8');
      expect(contents).toContain('"ID","Date"');
      expect(contents).toContain(yes);
      expect(contents).not.toContain(no);
    }
    const reportDownload = page.waitForEvent('download');
    await button('Download review workbook').click();
    const result = read(await readFile(await (await reportDownload).path()), { type: 'buffer' });
    expect(result.SheetNames).toEqual(['Review', 'Passing', 'Excluded', 'Checks']);
    expect(result.Sheets.Passing.B2.v).toBe('2024-02-29');
    expect(result.Sheets.Excluded.B2.v).toBe('2025-02-29');
    expect(result.Sheets.Review.C3.v).toContain('Date');
    await expect(page.getByLabel('Shared text')).toHaveValue(input);
  });
}
