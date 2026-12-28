import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';
test('Slides embeds audio/video, plays offline and exports the original media bytes', async ({
  page,
  context,
}) => {
  await page.goto('/slides/');
  await page.getByRole('button', { name: 'New presentation', exact: true }).click();
  await page
    .getByLabel('Add audio or video', { exact: true })
    .setInputFiles('fixtures/slide-tone.wav');
  await expect(
    page.getByRole('button', { name: 'audio: slide-tone.wav', exact: true }),
  ).toBeVisible();
  await page
    .getByLabel('Add audio or video', { exact: true })
    .setInputFiles('fixtures/slide-video.mp4');
  await expect(
    page.getByRole('button', { name: 'video: slide-video.mp4', exact: true }),
  ).toBeVisible();
  await page.getByLabel('Object y', { exact: true }).fill('260');
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
  const pending = page.waitForEvent('download');
  await page.getByRole('tab', { name: 'Export', exact: true }).click();
  await page.getByRole('button', { name: 'Export PPTX', exact: true }).click();
  const bytes = await readFile(await (await pending).path());
  const zip = unzipSync(bytes);
  for (const [name, ext] of [
    ['slide-tone', 'wav'],
    ['slide-video', 'mp4'],
  ]) {
    const path = Object.keys(zip).find((k) => k.startsWith('ppt/media/') && k.endsWith('.' + ext))!;
    expect(Buffer.from(zip[path])).toEqual(await readFile(`fixtures/${name}.${ext}`));
  }
  await page.goto('/slides/');
  await page.getByLabel('Open PPTX, ODP or OpenDesk presentation').setInputFiles({
    name: 'Clips.pptx',
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    buffer: bytes,
  });
  await page.getByRole('button', { name: 'Create editable copy' }).click();
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
  await expect(
    page.getByRole('button', { name: 'audio: slide-tone.wav', exact: true }),
  ).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'video: slide-video.mp4', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Present', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Presentation', exact: true });
  for (const kind of ['audio', 'video']) {
    const media = dialog.locator(kind);
    await expect(media).toHaveJSProperty('controls', true);
    await media.evaluate(async (el: HTMLMediaElement) => {
      el.muted = true;
      await el.play();
    });
    await expect
      .poll(() => media.evaluate((el: HTMLMediaElement) => el.currentTime))
      .toBeGreaterThan(0);
    await media.evaluate((el: HTMLMediaElement) => el.pause());
  }
  await dialog.getByRole('button', { name: 'Exit presentation', exact: true }).click();
  await context.setOffline(false);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
test('Slides rejects corrupt media and recovers for a valid import', async ({ page }) => {
  await page.goto('/slides/');
  await page.getByRole('button', { name: 'New presentation', exact: true }).click();
  await page.getByLabel('Add audio or video', { exact: true }).setInputFiles({
    name: 'broken.wav',
    mimeType: 'audio/wav',
    buffer: Buffer.from('corrupt media'),
  });
  await expect(page.getByRole('alert')).toContainText('corrupt');
  await expect(page.getByRole('button', { name: 'audio: broken.wav', exact: true })).toHaveCount(0);
  await page
    .getByLabel('Add audio or video', { exact: true })
    .setInputFiles('fixtures/slide-tone.wav');
  await expect(
    page.getByRole('button', { name: 'audio: slide-tone.wav', exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
});
test('Slides timeline reorders clicks without changing object stacking', async ({ page }, info) => {
  await page.goto('/slides/');
  await page.getByRole('button', { name: 'New presentation', exact: true }).click();
  for (const text of ['First build', 'Second build']) {
    await page.getByRole('button', { name: 'Add text', exact: true }).click();
    await page.getByRole('textbox', { name: 'Object text', exact: true }).fill(text);
    await page.getByLabel('Animation effect', { exact: true }).selectOption('fade');
  }
  await page.getByText('Animation timeline (2)', { exact: true }).click();
  await page
    .getByRole('button', { name: 'Move animation earlier: Second build', exact: true })
    .click();
  const timeline = page.locator('.slide-timeline');
  await expect(timeline.locator('li').first()).toContainText('Second build');
  await timeline.getByText('Edit timing for Second build', { exact: true }).click();
  await page.getByLabel('Timeline Second build Animation duration', { exact: true }).fill('0.2');
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
  await page.reload();
  await page.getByText('Animation timeline (2)', { exact: true }).click();
  await expect(timeline.locator('li').first()).toContainText('Second build');
  await timeline.getByRole('button', { name: 'Preview current slide', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Presentation', exact: true });
  await dialog.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(dialog.locator('[aria-label="text: Second build"]')).toBeVisible();
  await expect(dialog.locator('[aria-label="text: First build"]')).toBeHidden();
  await dialog.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(dialog.locator('[aria-label="text: First build"]')).toBeVisible();
  await dialog.getByRole('button', { name: 'Exit presentation', exact: true }).click();
  const order = await page
    .locator('.slide-workspace .slide-object')
    .evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
  expect(order.slice(-2)).toEqual(['text: First build', 'text: Second build']);
  await page.screenshot({
    path: `docs/screenshots/slides-timeline-${info.project.name}.png`,
    fullPage: true,
  });
});
