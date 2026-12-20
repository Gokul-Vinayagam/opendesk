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
  await page.getByRole('tab', { name: 'Export', exact: true }).click();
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
  await page.getByRole('tab', { name: 'Export', exact: true }).click();
  await page.getByRole('button', { name: 'Export PPTX', exact: true }).click();
  const download = await pending;
  const bytes = await readFile(await download.path());
  await expect(page.getByText('Export saved as a separate copy.')).toBeVisible();
  await page.goto('/slides/');
  await page.getByLabel('Open PPTX, ODP or OpenDesk presentation').setInputFiles({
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
  await page.getByRole('tab', { name: 'Design', exact: true }).click();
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
  await page.getByRole('tab', { name: 'Export', exact: true }).click();
  await page.getByRole('button', { name: 'Export PPTX', exact: true }).click();
  const file = await pending;
  const zip = unzipSync(await readFile(await file.path()));
  expect(strFromU8(zip['ppt/slides/slide1.xml'])).toContain('Shared brand');
  expect(strFromU8(zip['ppt/slides/slide2.xml'])).not.toContain('Shared brand');
});

test('Slides edits tables and charts and exports editable PowerPoint data', async ({ page }) => {
  await page.goto('/slides/');
  await page.getByRole('button', { name: 'New presentation', exact: true }).click();
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
  await page.getByRole('button', { name: 'Add table', exact: true }).click();
  await page.getByLabel('Data row 2 column 1', { exact: true }).fill('தமிழ்');
  await page.getByLabel('Data row 2 column 2', { exact: true }).fill('42');
  await page.getByRole('button', { name: 'Add chart', exact: true }).click();
  await page.getByRole('textbox', { name: 'Object text', exact: true }).fill('Quarterly sales');
  await page.getByLabel('Data row 2 column 2', { exact: true }).fill('99');
  await page.getByLabel('Chart type', { exact: true }).selectOption('line');
  await page.getByLabel('Data row 2 column 2', { exact: true }).fill('not a number');
  await page.getByRole('tab', { name: 'Export', exact: true }).click();
  await page.getByRole('button', { name: 'Export PDF', exact: true }).click();
  await expect(
    page.getByText('Fix invalid chart data before exporting.', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Export PPTX', exact: true }).click();
  await expect(
    page
      .locator('p[role="alert"]')
      .filter({ hasText: 'Every chart value must be a finite number.' }),
  ).toBeVisible();
  await page.getByLabel('Data row 2 column 2', { exact: true }).fill('99');
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'chart: Quarterly sales', exact: true }),
  ).toBeVisible();
  const pdfDownload = page.waitForEvent('download');
  await page.getByRole('tab', { name: 'Export', exact: true }).click();
  await page.getByRole('button', { name: 'Export PDF', exact: true }).click();
  expect(
    (await PDFDocument.load(await readFile(await (await pdfDownload).path()))).getPageCount(),
  ).toBe(1);
  await expect(page.getByText('Export saved as a separate copy.')).toBeVisible();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export PPTX', exact: true }).click();
  const out = await pending;
  const bytes = await readFile(await out.path());
  const zip = unzipSync(bytes);
  expect(strFromU8(zip['ppt/slides/slide1.xml'])).toContain('தமிழ்');
  const chart = Object.keys(zip).find((k) => /^ppt\/charts\/chart\d+\.xml$/.test(k))!;
  expect(strFromU8(zip[chart])).toContain('<c:lineChart>');
  expect(strFromU8(zip[chart])).toContain('99');
  await expect(page.getByText('Export saved as a separate copy.')).toBeVisible();
  await page.goto('/slides/');
  await page.getByLabel('Open PPTX, ODP or OpenDesk presentation').setInputFiles({
    name: 'Data.pptx',
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    buffer: bytes,
  });
  await page.getByRole('button', { name: 'Create editable copy', exact: true }).click();
  await page.getByRole('button', { name: 'chart: Quarterly sales', exact: true }).click();
  await expect(page.getByLabel('Data row 2 column 2', { exact: true })).toHaveValue('99');
  await expect(page.getByLabel('Chart type', { exact: true })).toHaveValue('line');
});

test('Slides saves animation timing and reveals objects before advancing', async ({ page }) => {
  await page.goto('/slides/');
  await page.getByRole('button', { name: 'New presentation', exact: true }).click();
  await page.getByRole('button', { name: 'Add text', exact: true }).click();
  await page.getByRole('textbox', { name: 'Object text', exact: true }).fill('Reveal on click');
  await page.getByLabel('Animation effect', { exact: true }).selectOption('fade');
  await page.getByLabel('Animation duration', { exact: true }).fill('0.2');
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
  await page.reload();
  await page.getByRole('button', { name: 'text: Reveal on click', exact: true }).click();
  await expect(page.getByLabel('Animation duration', { exact: true })).toHaveValue('0.2');
  await page.getByRole('button', { name: 'Present', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Presentation', exact: true });
  const object = dialog.locator('[aria-label="text: Reveal on click"]');
  await expect(object).toBeHidden();
  await dialog.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(object).toBeVisible();
  await expect(object.locator('.slide-object-content')).toHaveCSS('animation-name', 'object-fade');
  await expect(dialog.getByRole('button', { name: 'Next', exact: true })).toBeDisabled();
  await page.keyboard.press('ArrowRight');
  await expect(object).toBeVisible();
  await dialog.getByRole('button', { name: 'Exit presentation', exact: true }).click();
});
