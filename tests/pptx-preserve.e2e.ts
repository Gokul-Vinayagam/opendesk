import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import PptxGenJS from 'pptxgenjs';

test('edit slide 20 without losing unsupported objects or reformatting the PowerPoint package', async ({
  page,
}) => {
  test.setTimeout(75000);
  const pptx = new PptxGenJS();
  for (let i = 1; i <= 20; i++) {
    const slide = pptx.addSlide();
    slide.addText('Slide text ' + i, { x: 1, y: 2, w: 4, h: 1, bold: true, color: 'AC0334' });
    slide.addNotes('Notes ' + i);
    if (i === 8)
      slide.addImage({
        data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        x: 1,
        y: 1,
        w: 2,
        h: 1,
      });
  }
  const bytes = await pptx.write({ outputType: 'arraybuffer' });
  if (!(bytes instanceof ArrayBuffer)) throw new Error('Fixture generation failed');
  // ZIP directory markers are optional. Compare every file part including binary data.
  const original = unzipSync(new Uint8Array(bytes), { filter: (f) => !f.name.endsWith('/') });
  const part = 'ppt/slides/slide20.xml';
  const xml = strFromU8(original[part])
    .replace(/<p:spPr><a:xfrm>.*?<\/a:xfrm>/, '<p:spPr>')
    .replace('<p:nvPr></p:nvPr>', '<p:nvPr><p:ph idx="777"/></p:nvPr>');
  expect(xml).not.toContain('<p:spPr><a:xfrm>');
  expect(xml).toContain('idx="777"');
  original[part] = strToU8(xml);
  const open = async (buffer: Buffer) => {
    await page.goto('/slides/');
    await page.getByLabel('Open PPTX, ODP or OpenDesk presentation').setInputFiles({
      name: 'planning.pptx',
      mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      buffer,
    });
    await expect(page.getByRole('alert')).toContainText('unresolved placeholder position');
    await page.getByRole('button', { name: 'Edit text · Keep formatting' }).click();
    await page.getByLabel('Choose slide').selectOption('19');
  };
  await open(Buffer.from(zipSync(original)));
  const field = page.getByLabel('Text 1', { exact: true });
  await expect(field).toHaveValue('Slide text 20');
  await field.fill('Update & Tamil தமிழ்');
  await page.getByRole('button', { name: 'Previous slide' }).click();
  await expect(field).toHaveValue('Slide text 19');
  await page.getByRole('button', { name: 'Next slide' }).click();
  await expect(field).toHaveValue('Update & Tamil தமிழ்');
  await page.getByRole('button', { name: 'Close text editor' }).click();
  await page.getByRole('button', { name: 'Keep editing' }).click();
  await page.getByRole('button', { name: 'Save PPTX copy' }).click();
  const result = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PPTX' }).click();
  const file = await readFile(await (await result).path());
  const edited = unzipSync(file);
  expect(Object.keys(edited).sort()).toEqual(Object.keys(original).sort());
  for (const path in original) {
    if (path !== part)
      expect(Buffer.from(edited[path]).equals(Buffer.from(original[path])), path).toBe(true);
  }
  expect(strFromU8(edited[part])).toBe(xml.replace('Slide text 20', 'Update &amp; Tamil தமிழ்'));
  await open(file);
  await expect(field).toHaveValue('Update & Tamil தமிழ்');
  expect(
    await page
      .getByRole('dialog', { name: 'Edit PowerPoint text' })
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
});
