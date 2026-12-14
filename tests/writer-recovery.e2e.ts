import { test, expect } from '@playwright/test';
test('recovery journal survives interruption and unknown IDs are safe', async ({ page }) => {
  await page.goto('/writer/');
  await page.getByRole('button', { name: 'Blank document', exact: true }).click();
  await expect(page.locator('.writer-save')).toHaveText('Saved');
  const id = new URL(page.url()).searchParams.get('id')!;
  await page.evaluate((id) => {
    localStorage.setItem(
      'writer-draft-' + id,
      JSON.stringify({
        time: Date.now() + 1000,
        doc: {
          version: 1,
          id,
          name: 'Recovered work',
          setup: {
            size: 'A4',
            landscape: false,
            margin: 20,
            header: '',
            footer: '',
            numbers: true,
          },
          body: {
            type: 'doc',
            content: [
              {
                type: 'paragraph',
                content: [{ type: 'text', text: 'Recovered after interruption' }],
              },
            ],
          },
        },
      }),
    );
  }, id);
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Document content' })).toContainText(
    'Recovered after interruption',
  );
  await expect(page.locator('.writer-save')).toHaveText('Saved');
  expect(await page.evaluate((id) => localStorage.getItem('writer-draft-' + id), id)).toBeNull();
  await page.goto('/writer/?id=unknown');
  await expect(page.getByRole('alert')).toHaveText('Writer document not found on this device.');
  await page.getByRole('link', { name: 'Back to Writer' }).click();
  await page.getByRole('link', { name: 'Recovered work', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Document content' })).toContainText(
    'Recovered after interruption',
  );
});
