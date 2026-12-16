import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { unzipSync, strFromU8 } from 'fflate';
import { PDFDocument } from 'pdf-lib';
test('Slides edits, recovers, presents and exports actual files', async ({
  page,
  context,
}, info) => {
  await page.goto('/slides/');
  await page.getByRole('button', { name: 'New presentation', exact: true }).click();
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
  await page.getByRole('button', { name: 'Add text', exact: true }).click();
  await page
    .getByRole('textbox', { name: 'Object text', exact: true })
    .fill('Hello presentation 2026');
  await page.getByLabel('Object x', { exact: true }).fill('120');
  await page.getByLabel('Object width', { exact: true }).fill('700');
  await page.getByLabel('Speaker notes', { exact: true }).fill('Explain the plan');
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'text: Hello presentation 2026', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Duplicate slide', exact: true }).click();
  await page.getByRole('button', { name: 'Present', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Presentation', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByText(/Slide 2 \/ 2/)).toBeVisible();
  await page.getByRole('button', { name: 'Exit presentation', exact: true }).click();
  for (const format of ['PPTX', 'PDF']) {
    const event = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export ' + format, exact: true }).click();
    const out = await event;
    const bytes = await readFile(await out.path());
    if (format === 'PPTX') {
      const zip = unzipSync(bytes);
      expect(strFromU8(zip['ppt/slides/slide1.xml'])).toContain('Hello presentation 2026');
      expect(zip['ppt/slides/slide2.xml']).toBeDefined();
    } else expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2);
    await expect(page.getByText('Export saved as a separate copy.')).toBeVisible();
  }
  await page.goto('/');
  await page.locator('.file-name').filter({ hasText: 'Untitled presentation.pdf' }).click();
  await page.getByPlaceholder('Search this PDF').fill('2026');
  await expect(page.getByText('2 pages found')).toBeVisible();
  await page.goBack();
  await page
    .locator('.file-name')
    .filter({ hasText: 'Untitled presentation.openslides' })
    .first()
    .click();
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'text: Hello presentation 2026', exact: true }),
  ).toBeVisible();
  await context.setOffline(false);
  await page.screenshot({
    path: `docs/screenshots/slides-${info.project.name}.png`,
    fullPage: true,
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('Slides imports an editable PowerPoint copy and preserves its original', async ({ page }) => {
  await page.goto('/slides/');
  await page.getByRole('button', { name: 'Project proposal', exact: true }).click();
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export PPTX', exact: true }).click();
  const download = await pending;
  const bytes = await readFile(await download.path());
  await expect(page.getByText('Export saved as a separate copy.')).toBeVisible();
  await page.goto('/slides/');
  await page.getByLabel('Open PPTX or OpenDesk presentation').setInputFiles({
    name: 'Imported proposal.pptx',
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    buffer: bytes,
  });
  await expect(page.getByText('Review imported presentation', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Create editable copy', exact: true }).click();
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
  await page.getByRole('button', { name: 'text: The opportunity', exact: true }).click();
  await page.getByRole('textbox', { name: 'Object text', exact: true }).fill('Updated opportunity');
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'text: Updated opportunity', exact: true }),
  ).toBeVisible();
  await page.goto('/');
  await expect(
    page.locator('.file-name').filter({ hasText: 'Imported proposal.pptx' }),
  ).toHaveCount(1);
});

test('Slides master edits propagate, can be hidden, and survive reload and export', async ({
  page,
}) => {
  await page.goto('/slides/');
  await page.getByRole('button', { name: 'New presentation', exact: true }).click();
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
  await page.getByRole('button', { name: 'Add slide', exact: true }).click();
  await page.getByRole('button', { name: 'Edit presentation master', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Presentation master', exact: true });
  await dialog.getByRole('button', { name: 'Add master text', exact: true }).click();
  await dialog.getByRole('textbox', { name: 'Object text', exact: true }).fill('Shared brand');
  await dialog.getByRole('button', { name: 'Close master editor', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'text: Shared brand', exact: true }),
  ).toBeDisabled();
  await page.getByLabel('Hide master on this slide').check();
  await expect(page.getByRole('button', { name: 'text: Shared brand', exact: true })).toHaveCount(
    0,
  );
  await page
    .getByRole('navigation', { name: 'Slides', exact: true })
    .getByRole('button')
    .first()
    .click();
  await expect(page.getByRole('button', { name: 'text: Shared brand', exact: true })).toBeVisible();
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
  await page.reload();
  await expect(page.getByRole('button', { name: 'text: Shared brand', exact: true })).toBeVisible();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export PPTX', exact: true }).click();
  const file = await pending;
  const zip = unzipSync(await readFile(await file.path()));
  expect(strFromU8(zip['ppt/slides/slide1.xml'])).toContain('Shared brand');
  expect(strFromU8(zip['ppt/slides/slide2.xml'])).not.toContain('Shared brand');
});
