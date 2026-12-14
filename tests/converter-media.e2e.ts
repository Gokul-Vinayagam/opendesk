import { test, expect } from '@playwright/test';
import { files, finish, bulk } from './converter-helpers';
test.setTimeout(180000);
test.use({ actionTimeout: 15000 });
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { unzipSync, strFromU8 } from 'fflate';
import { readFile } from 'node:fs/promises';
import UTIF from 'utif';
import { presentationFixtures, phrase } from './converter-fixtures';
import { bmp } from '../src/features/converter/imageCore';
test('image matrix resizes all inputs, preserves alpha and validates formats', async ({ page }) => {
  await page.goto('/convert/');
  const images = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 80;
    c.height = 40;
    const x = c.getContext('2d')!;
    x.fillStyle = '#336699';
    x.fillRect(0, 0, 40, 40);
    return Object.fromEntries(
      ['png', 'jpeg', 'webp'].map((f) => [
        f,
        Array.from(
          Uint8Array.from(atob(c.toDataURL('image/' + f).split(',')[1]), (c) => c.charCodeAt(0)),
        ),
      ]),
    );
  });
  const rgba = new Uint8ClampedArray(80 * 40 * 4);
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = 51;
    rgba[i + 1] = 102;
    rgba[i + 2] = 153;
    rgba[i + 3] = 255;
  }
  const source = {
    png: Buffer.from(images.png),
    jpg: Buffer.from(images.jpeg),
    webp: Buffer.from(images.webp),
    bmp: Buffer.from(bmp(rgba, 80, 40)),
    tiff: Buffer.from(UTIF.encodeImage(new Uint8Array(rgba), 80, 40)),
    svg: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><rect width="40" height="40" fill="#336699"/></svg>',
    ),
  };
  const inputs = Object.entries(source).flatMap(([s, buffer]) =>
    ['png', 'jpg', 'webp', 'bmp', 'pdf', 'zip'].map((target) => ({
      name: s + '-' + target + '.' + s,
      buffer,
      target,
    })),
  );
  await files(page, inputs);
  await page.getByText('Settings, presets and batch names', { exact: true }).click();
  await page.getByLabel('Maximum width (px)', { exact: true }).fill('40');
  await finish(page, inputs.length);
  const archive = await bulk(page);
  expect(Object.keys(archive)).toHaveLength(inputs.length);
  for (const [name, data] of Object.entries(archive)) {
    if (name.endsWith('.pdf')) expect((await PDFDocument.load(data)).getPageCount()).toBe(1);
    else if (name.endsWith('.zip')) expect(Object.keys(unzipSync(data))).toHaveLength(1);
    else if (name.endsWith('.bmp')) {
      expect(new DataView(data.buffer, data.byteOffset).getInt32(18, true)).toBe(40);
    } else {
      const result = await page.evaluate(async (bytes) => {
        const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
        const size = [bitmap.width, bitmap.height];
        bitmap.close();
        return size;
      }, Array.from(data));
      expect(result).toEqual([40, 20]);
    }
  }
  const png = Object.entries(archive).find(
    ([n]) => n.includes('png-png') && n.endsWith('.png'),
  )![1];
  expect(
    await page.evaluate(async (bytes) => {
      const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
      const c = document.createElement('canvas');
      c.width = 40;
      c.height = 20;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      return ctx.getImageData(35, 10, 1, 1).data[3];
    }, Array.from(png)),
  ).toBe(0);
});
test('PPTX and ODP extraction and simplified slide rendering produce real outputs', async ({
  page,
}) => {
  const sources = presentationFixtures();
  const inputs = Object.entries(sources).flatMap(([s, buffer]) =>
    ['txt', 'json', 'pdf', 'png', 'jpg', 'zip'].map((target) => ({
      name: s + '-' + target + '.' + s,
      buffer,
      target,
    })),
  );
  await files(page, inputs);
  await page.getByText('Settings, presets and batch names', { exact: true }).click();
  await page.getByLabel('Allow simplified slide layout').check();
  await finish(page, inputs.length);
  const archive = await bulk(page);
  for (const [name, data] of Object.entries(archive)) {
    if (name.endsWith('.txt') || name.endsWith('.json'))
      expect(strFromU8(data)).toContain('Slide text 13579');
    else if (name.endsWith('.pdf')) expect((await PDFDocument.load(data)).getPageCount()).toBe(1);
    else if (!name.endsWith('.zip')) expect(data.byteLength).toBeGreaterThan(500);
  }
});
test('PDF page and text matrix, JSON/XML and archive extraction', async ({ page }) => {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  pdf.addPage([200, 200]).drawText('PDF extraction 24680', { x: 10, y: 100, font, size: 12 });
  pdf.addPage([200, 200]).drawText('Second page', { x: 10, y: 100, font, size: 12 });
  const buffer = Buffer.from(await pdf.save());
  const inputs = ['txt', 'html', 'md', 'png', 'jpg', 'webp', 'zip'].map((target) => ({
    name: 'source-' + target + '.pdf',
    buffer,
    target,
  }));
  inputs.push(
    { name: 'data.json', buffer: Buffer.from(JSON.stringify({ value: phrase })), target: 'xml' },
    {
      name: 'data.xml',
      buffer: Buffer.from('<root><item>' + phrase + '</item></root>'),
      target: 'json',
    },
  );
  await files(page, inputs);
  await finish(page, inputs.length);
  const archive = await bulk(page);
  expect(Object.keys(archive)).toHaveLength(12);
  for (const [name, data] of Object.entries(archive)) {
    if (/\.(txt|html|md)$/.test(name)) expect(strFromU8(data)).toContain('24680');
  }
  const zip = Object.values(archive).find((data) => data[0] === 80 && data[1] === 75)!;
  await files(page, [{ name: 'archive.zip', buffer: Buffer.from(zip), target: 'zip' }]);
  await finish(page, 1);
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download 1', exact: true }).click();
  const extracted = await readFile(await (await pending).path());
  expect(extracted.equals(buffer)).toBe(true);
});
