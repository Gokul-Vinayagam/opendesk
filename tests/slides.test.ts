import { expect, it } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { deck, item, readDeck, saveDeck } from '../src/features/slides/model';
import { pptxExport } from '../src/features/slides/pptxExport';
import { getFile } from '../src/lib/storage';
it('preserves native presentation objects and notes in IndexedDB', async () => {
  const d = deck('Planning');
  d.slides[0].notes = 'Private speaker notes';
  d.slides[0].items.push({ ...item('ellipse'), rotation: 30 });
  await saveDeck(d);
  const f = await getFile(d.id);
  expect(readDeck(await f!.blob.text())).toEqual(d);
});
it('rejects remote images, invalid geometry and oversized documents', () => {
  const d = deck();
  d.slides[0].items = [{ ...item('image'), src: 'https://example.com/tracker.png' }];
  expect(() => readDeck(JSON.stringify(d))).toThrow('local');
  d.slides[0].items = [{ ...item(), width: 99999 }];
  expect(() => readDeck(JSON.stringify(d))).toThrow('bounds');
  expect(() => readDeck('null')).toThrow('Invalid');
});
it('writes real editable PPTX objects, Unicode text and speaker notes', async () => {
  const d = deck('Quarterly report');
  d.slides[0].items[0].text = 'தமிழ் café 2026';
  d.slides[0].items.push(item('ellipse'));
  d.slides[0].notes = 'Discuss growth';
  const bytes = await pptxExport(d),
    zip = unzipSync(new Uint8Array(bytes));
  expect(strFromU8(zip['ppt/slides/slide1.xml'])).toContain('தமிழ் café 2026');
  expect(strFromU8(zip['ppt/slides/slide1.xml'])).toContain('ellipse');
  expect(strFromU8(zip['ppt/notesSlides/notesSlide1.xml'])).toContain('Discuss growth');
  expect(d.slides[0].items).toHaveLength(2);
});

it('creates original templates and applies themes without changing originals', async () => {
  const { fromTemplate, applyTheme, templates } = await import('../src/features/slides/templates');
  for (const name of Object.keys(templates) as (keyof typeof templates)[]) {
    const d = fromTemplate(name);
    expect(readDeck(JSON.stringify(d)).slides.length).toBeGreaterThan(2);
    const themed = applyTheme(d, 'Midnight');
    expect(themed.slides[0].background).toBe('#101b2c');
    expect(d.slides[0].background).toBe('#f5faf6');
  }
});

it('reopens editable PPTX text, geometry, shapes, colors and notes', async () => {
  const { fromPptx } = await import('../src/features/slides/import');
  const d = deck('Round trip');
  const s = d.slides[0];
  s.background = '#123456';
  s.notes = 'Presenter notes';
  s.items[0] = {
    ...s.items[0],
    text: 'தமிழ் café',
    bold: true,
    color: '#abcdef',
    align: 'center',
    rotation: 30,
  };
  s.items.push(item('ellipse'));
  const bytes = await pptxExport(d);
  const restored = fromPptx(unzipSync(new Uint8Array(bytes)), 'Round trip.pptx');
  expect(restored.slides[0].notes).toContain('Presenter notes');
  expect(restored.slides[0].background).toBe('#123456');
  expect(restored.slides[0].items[0]).toMatchObject({
    text: 'தமிழ் café',
    bold: true,
    color: '#ABCDEF',
    align: 'center',
    rotation: 30,
  });
  expect(restored.slides[0].items[1].kind).toBe('ellipse');
  expect(restored.id).not.toBe(d.id);
});
it('refuses unsupported PPTX objects rather than silently discarding them', async () => {
  const { fromPptx } = await import('../src/features/slides/import');
  const { strToU8 } = await import('fflate');
  const zip = unzipSync(new Uint8Array(await pptxExport(deck())));
  zip['ppt/slides/slide1.xml'] = strToU8(
    strFromU8(zip['ppt/slides/slide1.xml']).replace('</p:spTree>', '<p:graphicFrame/></p:spTree>'),
  );
  expect(() => fromPptx(zip, 'test.pptx')).toThrow('unsupported objects');
});
