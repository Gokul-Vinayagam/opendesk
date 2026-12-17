import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
test('Slides persists keyboard and pointer ink and saves an annotated copy', async ({
  page,
}, info) => {
  await page.goto('/slides/');
  await page.getByRole('button', { name: 'New presentation', exact: true }).click();
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
  const source = page.url();
  await page.getByRole('button', { name: 'Present', exact: true }).click();
  await page.getByLabel('Ink tool', { exact: true }).selectOption('pen');
  const canvas = page.getByRole('application', { name: 'Presentation ink canvas' });
  await canvas.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  const rect = await canvas.boundingBox();
  await page.mouse.move(rect!.x + 20, rect!.y + 20);
  await page.mouse.down();
  await page.mouse.move(rect!.x + 60, rect!.y + 40, { steps: 4 });
  await page.mouse.up();
  if (info.project.name.includes('mobile')) await page.touchscreen.tap(rect!.x + 30, rect!.y + 60);
  await page.getByLabel('Ink tool', { exact: true }).selectOption('erase');
  await canvas.click({ position: { x: rect!.width / 2, y: rect!.height / 2 } });
  await expect
    .poll(() =>
      canvas.evaluate(
        (c: HTMLCanvasElement) => c.getContext('2d')!.getImageData(640, 360, 1, 1).data[3],
      ),
    )
    .toBe(0);
  await page.getByRole('button', { name: 'Undo ink', exact: true }).click();
  await page.getByRole('button', { name: 'Clear slide ink', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Clear slide ink', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Undo ink', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Clear slide ink', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Exit presentation', exact: true }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Present', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Clear slide ink', exact: true })).toBeEnabled();
  await expect
    .poll(() =>
      canvas.evaluate(
        (c: HTMLCanvasElement) => c.getContext('2d')!.getImageData(640, 360, 1, 1).data[3],
      ),
    )
    .toBeGreaterThan(0);
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save ink as copy', exact: true }).click();
  const copy = JSON.parse((await readFile(await (await pending).path())).toString()) as {
    id: string;
    slides: { items: { kind: string; text: string; src: string }[] }[];
  };
  const ink = copy.slides[0].items.find((o) => o.text === 'Presentation ink')!;
  expect(ink.kind).toBe('image');
  expect(ink.src.startsWith('data:image/png;base64,')).toBe(true);
  expect(Buffer.from(ink.src.split(',')[1], 'base64').subarray(1, 4).toString()).toBe('PNG');
  await expect(
    page.getByText('Annotated copy saved to All files. Original unchanged.'),
  ).toBeVisible();
  await page.screenshot({
    path: `docs/screenshots/slides-ink-${info.project.name}.png`,
    fullPage: true,
  });
  await page.getByRole('button', { name: 'Exit presentation', exact: true }).click();
  await page.goto('/slides/?id=' + copy.id);
  await expect(
    page.getByRole('button', { name: 'image: Presentation ink', exact: true }),
  ).toBeVisible();
  await page.goto(source);
  await expect(
    page.getByRole('button', { name: 'image: Presentation ink', exact: true }),
  ).toHaveCount(0);
});
test('Slides retains real video caption cues and transcripts offline', async ({
  page,
  context,
}) => {
  await page.goto('/slides/');
  await page.getByRole('button', { name: 'New presentation', exact: true }).click();
  await page
    .getByLabel('Add audio or video', { exact: true })
    .setInputFiles('fixtures/slide-video.mp4');
  await expect(
    page.getByRole('button', { name: 'video: slide-video.mp4', exact: true }),
  ).toBeVisible();
  await page
    .getByLabel('Media transcript', { exact: true })
    .fill('The video shows a green background.');
  await page.getByLabel('Caption language', { exact: true }).selectOption('ta');
  await page
    .getByLabel('Import WebVTT captions', { exact: true })
    .setInputFiles('fixtures/slides-captions.vtt');
  await expect(page.getByText(/1 caption cues/)).toBeVisible();
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: 'Present', exact: true }).click();
  const video = page.locator('dialog video');
  await expect
    .poll(() =>
      video.evaluate(
        (v: HTMLVideoElement) => (v.textTracks[0]?.cues?.[0] as VTTCue | undefined)?.text,
      ),
    )
    .toBe('தமிழ் — local video captions');
  await video.evaluate(async (v: HTMLVideoElement) => {
    v.muted = true;
    await v.play();
  });
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.textTracks[0]?.activeCues?.length))
    .toBe(1);
  await page.getByRole('button', { name: 'Media transcripts', exact: true }).focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('region', { name: 'Media transcripts' })).toContainText(
    'The video shows a green background.',
  );
  await page.getByRole('button', { name: 'Exit presentation', exact: true }).click();
  await context.setOffline(false);
});

test('Slides protects unsaved ink when local storage fails', async ({ page }) => {
  await page.goto('/slides/');
  await page.getByRole('button', { name: 'New presentation', exact: true }).click();
  await expect(page.getByLabel('Presentation save status')).toHaveText('Saved');
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key.startsWith('slides-ink-'))
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      original.call(this, key, value);
    };
  });
  await page.getByRole('button', { name: 'Present', exact: true }).click();
  await page.getByLabel('Ink tool', { exact: true }).selectOption('pen');
  await page.getByRole('application', { name: 'Presentation ink canvas' }).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Ink could not be saved');
  await page.getByRole('button', { name: 'Exit presentation', exact: true }).click();
  const warning = page.getByRole('dialog', { name: 'Unsaved presentation ink', exact: true });
  await expect(warning).toBeVisible();
  await warning.getByRole('button', { name: 'Cancel', exact: true }).focus();
  await page.keyboard.press('Space');
  await expect(warning).toHaveCount(0);
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save ink as copy', exact: true }).click();
  await pending;
  await expect(
    page.getByText('Annotated copy saved to All files. Original unchanged.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Exit presentation', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Presentation', exact: true })).toHaveCount(0);
});
