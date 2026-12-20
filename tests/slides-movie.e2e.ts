import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true }).click();
async function openMovie(page: Page) {
  await tab(page, 'Export');
  await click(page, 'Export movie');
  const dialog = page.getByRole('dialog', { name: 'Export movie', exact: true });
  await expect(dialog.getByLabel('Movie format')).toBeVisible();
  return dialog;
}
async function download(page: Page, format: string) {
  const event = page.waitForEvent('download');
  await click(page, 'Create ' + format);
  const file = await Promise.race([
    event,
    page
      .locator('.slides-editor > [role=alert]')
      .waitFor({ state: 'visible' })
      .then(async () => {
        throw new Error(await page.locator('.slides-editor > [role=alert]').innerText());
      }),
  ]);
  expect(file.suggestedFilename()).toMatch(new RegExp('\\.' + format.toLowerCase() + '$'));
  await expect(page.getByText('Export saved as a separate copy.')).toBeVisible();
  return readFile(await file.path());
}
test('Export visible slides offline, validate GIF frames, delays and saved copy', async ({
  page,
  context,
}, info) => {
  await page.goto('/slides/');
  await click(page, 'Project proposal');
  await page
    .getByRole('navigation', { name: 'Slides', exact: true })
    .getByRole('button')
    .nth(1)
    .click();
  await tab(page, 'Show');
  await page.getByLabel('Hide slide from show').check();
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
  await context.setOffline(true);
  const dialog = await openMovie(page);
  await dialog.getByLabel('Movie format').selectOption('gif');
  await dialog.getByLabel('Seconds per scene').fill('60');
  await expect(dialog.getByRole('status')).toContainText('2 minutes');
  await expect(dialog.getByRole('button', { name: 'Create GIF' })).toBeDisabled();
  await dialog.getByLabel('Seconds per scene').fill('2');
  await dialog.getByLabel('Movie transition').selectOption('Push');
  await expect(dialog.getByRole('status')).toHaveText('3 scenes · 6 seconds');
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  if (['chromium', 'mobile-chrome'].includes(info.project.name)) {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: 'docs/screenshots/slides-movie-' + info.project.name + '.png' });
  }
  const file = await download(page, 'GIF');
  expect(file.toString('ascii', 0, 6)).toBe('GIF89a');
  expect(file.readUInt16LE(6)).toBe(640);
  expect(file.readUInt16LE(8)).toBe(360);
  expect(file.at(-1)).toBe(59);
  expect(file.includes('NETSCAPE2.0')).toBe(true);
  const delays: number[] = [];
  let i = 13 + 3 * (2 << (file[10] & 7));
  while (i < file.length - 1) {
    const kind = file[i++];
    if (kind === 0x21) {
      if (file[i++] === 0xf9) delays.push(file.readUInt16LE(i + 2) * 10);
    } else {
      expect(kind).toBe(0x2c);
      const packed = file[i + 8];
      i += 9 + (packed & 128 ? 3 * (2 << (packed & 7)) : 0) + 1;
    }
    while (file[i]) i += file[i] + 1;
    i++;
  }
  expect(delays).toEqual([2000, 120, 120, 120, 1640, 120, 120, 120, 1640]);
  const dims = await page.evaluate(
    async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      return [img.naturalWidth, img.naturalHeight];
    },
    'data:image/gif;base64,' + file.toString('base64'),
  );
  expect(dims).toEqual([640, 360]);
  await page.getByRole('link', { name: 'All files', exact: true }).first().click();
  await expect(
    page.locator('.file-name').filter({ hasText: 'Project proposal.gif' }).first(),
  ).toBeVisible();
  await page.locator('.file-name').filter({ hasText: 'Project proposal.gif' }).first().click();
  await click(page, 'Play GIF');
  const preview = page.getByRole('img', { name: 'Project proposal.gif' });
  await expect(preview).toBeVisible();
  await expect.poll(() => preview.evaluate((e) => (e as HTMLImageElement).naturalWidth)).toBe(640);
  await click(page, 'Stop GIF');
  await expect(preview).toHaveCount(0);
});
test('Decode exported MP4 frames across a slide change, or verify explicit GIF fallback', async ({
  page,
}, info) => {
  await page.goto('/slides/');
  await click(page, 'New presentation');
  await tab(page, 'Design');
  await page.getByLabel('Background', { exact: true }).fill('#ff0000');
  await tab(page, 'Insert');
  await click(page, 'Add slide');
  await tab(page, 'Design');
  await page.getByLabel('Background', { exact: true }).fill('#0000ff');
  const dialog = await openMovie(page);
  const format = await dialog.getByLabel('Movie format').inputValue();
  if (info.project.name === 'chromium') expect(['avc', 'vp9']).toContain(format);
  if (format === 'gif') {
    await expect(dialog.getByText(/MP4 needs a browser/)).toBeVisible();
    await dialog.getByLabel('Loop GIF').uncheck();
    const data = await download(page, 'GIF');
    expect(data.includes('NETSCAPE2.0')).toBe(false);
    return;
  }
  await dialog.getByLabel('Seconds per scene').fill('1');
  const file = await download(page, 'MP4');
  expect(file.toString('ascii', 4, 8)).toBe('ftyp');
  expect(file.includes(format === 'avc' ? 'avc1' : 'vp09')).toBe(true);
  // Exercise the saved blob via the visible player. Mobile WebKit may suspend detached videos.
  await page.getByRole('link', { name: 'All files', exact: true }).first().click();
  await page.locator('.file-name').filter({ hasText: 'Untitled presentation.mp4' }).first().click();
  const preview = page.locator('.file-media video');
  await expect(preview).toBeVisible();
  await expect.poll(() => preview.evaluate((v: HTMLVideoElement) => v.videoWidth)).toBe(1280);
  const copy = await preview.evaluate(async (v: HTMLVideoElement) => {
    const bytes = await (await fetch(v.src)).arrayBuffer();
    return Array.from(new Uint8Array(bytes));
  });
  expect(Buffer.from(copy)).toEqual(file);
  await preview.evaluate(async (v: HTMLVideoElement) => {
    v.muted = true;
    await v.play();
    v.pause();
  });
  const pixel = () =>
    preview.evaluate((v: HTMLVideoElement) => {
      const c = document.createElement('canvas').getContext('2d')!;
      c.drawImage(v, 0, 0);
      return Array.from(c.getImageData(52, 52, 1, 1).data);
    });
  const meta = await preview.evaluate((v: HTMLVideoElement) => [
    v.videoWidth,
    v.videoHeight,
    v.duration,
  ]);
  expect(meta.slice(0, 2)).toEqual([1280, 720]);
  expect(meta[2]).toBeCloseTo(2, 1);
  await expect.poll(async () => (await pixel())[0]).toBeGreaterThan(240);
  expect((await pixel())[2]).toBeLessThan(50);
  await preview.evaluate(async (v: HTMLVideoElement) => {
    await v.play();
  });
  await expect
    .poll(() => preview.evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(1.5);
  await expect.poll(async () => (await pixel())[2]).toBeGreaterThan(240);
  expect((await pixel())[0]).toBeLessThan(50);
});
test('Cancel a movie without saving a partial output and retry on the same deck', async ({
  page,
}) => {
  await page.goto('/slides/');
  await click(page, 'Pitch deck');
  const dialog = await openMovie(page);
  await dialog.getByLabel('Movie format').selectOption('gif');
  await click(page, 'Create GIF');
  await click(page, 'Cancel operation');
  await expect(page.getByText('Cancelled. Original unchanged.')).toBeVisible();
  await click(page, 'Export movie');
  await dialog.getByLabel('Movie transition').selectOption('Cut');
  const output = await download(page, 'GIF');
  expect(output.at(-1)).toBe(59);
  await page.getByRole('link', { name: 'All files', exact: true }).first().click();
  await expect(page.locator('.file-name').filter({ hasText: 'Pitch deck.gif' })).toHaveCount(1);
});
