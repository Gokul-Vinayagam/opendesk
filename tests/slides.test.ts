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

it('inherits one master across slides, supports hiding, and preserves native saves', async () => {
  const { visibleSlide, promoteToMaster } = await import('../src/features/slides/master');
  const { slide } = await import('../src/features/slides/model');
  let d = deck();
  const original = JSON.stringify(d);
  d = promoteToMaster(d, d.slides[0].id, d.slides[0].items[0].id);
  d.slides.push(slide());
  expect(d.slides[0].items).toHaveLength(0);
  expect(visibleSlide(d, d.slides[1]).items[0].text).toBe('Untitled presentation');
  d.master![0].text = 'Shared brand';
  expect(visibleSlide(d, d.slides[0]).items[0].text).toBe('Shared brand');
  d.slides[1].hideMaster = true;
  expect(visibleSlide(d, d.slides[1]).items).toHaveLength(0);
  await saveDeck(d);
  expect(readDeck(await (await getFile(d.id))!.blob.text())).toEqual(d);
  expect(JSON.parse(original).slides[0].items).toHaveLength(1);
});
it('exports master objects on visible slides only', async () => {
  const { slide } = await import('../src/features/slides/model');
  const d = deck();
  d.master = [{ ...item(), text: 'Brand footer', y: 650, height: 40 }];
  d.slides.push({ ...slide(), hideMaster: true });
  const zip = unzipSync(new Uint8Array(await pptxExport(d)));
  expect(strFromU8(zip['ppt/slides/slide1.xml'])).toContain('Brand footer');
  expect(strFromU8(zip['ppt/slides/slide2.xml'])).not.toContain('Brand footer');
  d.master[0].src = 'https://example.com/x';
  d.master[0].kind = 'image';
  expect(() => readDeck(JSON.stringify(d))).toThrow('local');
});

it('round-trips real editable PPTX tables and chart data', async () => {
  const { fromPptx } = await import('../src/features/slides/import');
  const d = deck();
  d.slides[0].items = [
    {
      ...item('table'),
      rows: [
        ['Team', 'Sales'],
        ['தமிழ்', '42'],
      ],
    },
    {
      ...item('chart'),
      text: 'Revenue',
      rows: [
        ['Quarter', 'Actual', 'Plan'],
        ['Q1', '10', '12'],
        ['Q2', '20', '25'],
      ],
      chartKind: 'column',
    },
  ];
  const zip = unzipSync(new Uint8Array(await pptxExport(d)));
  expect(strFromU8(zip['ppt/slides/slide1.xml'])).toContain('<a:tbl>');
  expect(
    strFromU8(zip[Object.keys(zip).find((k) => /^ppt\/charts\/chart\d+\.xml$/.test(k))!]),
  ).toContain('<c:barChart>');
  const restored = fromPptx(zip, 'Data.pptx');
  expect(restored.slides[0].items[0].rows).toEqual(d.slides[0].items[0].rows);
  expect(restored.slides[0].items[1].rows).toEqual(d.slides[0].items[1].rows);
});
it.each(['column', 'line', 'pie'] as const)(
  'exports %s charts and rejects non-numeric data',
  async (kind) => {
    const { series } = await import('../src/features/slides/dataObjects');
    const d = deck();
    d.slides[0].items = [{ ...item('chart'), chartKind: kind }];
    expect(series(d.slides[0].items[0])[0].values).toEqual([10, 20]);
    const zip = unzipSync(new Uint8Array(await pptxExport(d)));
    expect(
      zip[Object.keys(zip).find((k) => /^ppt\/charts\/chart\d+\.xml$/.test(k))!],
    ).toBeDefined();
    d.slides[0].items[0].rows![1][1] = 'invalid';
    await expect(pptxExport(d)).rejects.toThrow('finite number');
  },
);

it('persists animation timing and orders click builds without hiding automatic objects', async () => {
  const { clickSteps, activeObject } = await import('../src/features/slides/animation');
  const d = deck();
  d.slides[0].items = ['click', 'auto', 'click'].map((trigger) => ({
    ...item(),
    animation: { effect: 'fade', trigger: trigger as 'click' | 'auto', delay: 0.3, duration: 1 },
  }));
  await saveDeck(d);
  const s = readDeck(await (await getFile(d.id))!.blob.text()).slides[0];
  expect(clickSteps(s)).toBe(2);
  expect(s.items.map((_, i) => activeObject(s, i, 0))).toEqual([false, true, false]);
  expect(s.items.map((_, i) => activeObject(s, i, 1))).toEqual([true, true, false]);
  expect(s.items.map((_, i) => activeObject(s, i, 2))).toEqual([true, true, true]);
  expect(s.items[0].animation).toEqual(d.slides[0].items[0].animation);
  s.items[0].animation!.duration = -1;
  expect(() => readDeck(JSON.stringify(d))).not.toThrow();
  expect(() => readDeck(JSON.stringify({ ...d, slides: [s] }))).toThrow('animation');
});
it('accepts package-root relationships and refuses external or escaping paths', async () => {
  const { relativePath } = await import('../src/features/converter/slideModel');
  expect(relativePath('ppt/slides/slide1.xml', '/ppt/charts/chart1.xml')).toBe(
    'ppt/charts/chart1.xml',
  );
  for (const path of ['https://example.com/a', '//example.com/a', '../../../secret', 'file:secret'])
    expect(() => relativePath('ppt/slides/slide1.xml', path)).toThrow();
});
it('refuses sparse chart caches rather than shifting data onto the wrong category', async () => {
  const { fromPptx } = await import('../src/features/slides/import');
  const { strToU8 } = await import('fflate');
  const d = deck();
  d.slides[0].items = [item('chart')];
  const zip = unzipSync(new Uint8Array(await pptxExport(d)));
  const path = Object.keys(zip).find((k) => /^ppt\/charts\/chart\d+\.xml$/.test(k))!;
  zip[path] = strToU8(strFromU8(zip[path]).replace('idx="1"', 'idx="4"'));
  expect(() => fromPptx(zip, 'Broken.pptx')).toThrow('sparse');
});
