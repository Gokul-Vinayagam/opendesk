import { it, expect } from 'vitest';
import { strFromU8, strToU8, unzipSync } from 'fflate';
import { deck, slide, item, readDeck } from '../src/features/slides/model';
import { showOrder, nextPosition } from '../src/features/slides/show';
import { fromOdp, fromPptx } from '../src/features/slides/import';
import { odpExport, odpMime } from '../src/features/slides/odpExport';
import { pptxExport } from '../src/features/slides/pptxExport';
import { approximated } from '../src/features/slides/pptxShow';
import { transitions } from '../src/features/slides/transitions';
import { xmlDocument, descendants } from '../src/features/converter/xml';

it('writes timed PresentationML choices, fallback transitions, names and hidden states', async () => {
  const d = deck();
  d.slides = transitions.map((transition, i) => ({
    ...slide(),
    transition,
    duration: 1.25,
    advance: 3.75,
    hidden: i % 2 === 1,
    name: 'Sales & <$&> ' + i,
    items: [{ ...item('ellipse'), text: 'Growth' }],
  }));
  const entries = unzipSync(new Uint8Array(await pptxExport(d)));
  const restored = fromPptx(entries, 'Slides.pptx');
  for (const [i, s] of d.slides.entries()) {
    const doc = xmlDocument(strFromU8(entries['ppt/slides/slide' + (i + 1) + '.xml']));
    const [choice, fallback] = descendants(doc, 'transition');
    expect(
      choice.getAttributeNS('http://schemas.microsoft.com/office/powerpoint/2010/main', 'dur'),
    ).toBe('1250');
    expect(fallback.getAttribute('advTm')).toBe('3750');
    expect(fallback.firstElementChild?.localName).toBe(choice.firstElementChild?.localName);
    expect(restored.slides[i]).toMatchObject({
      name: s.name,
      advance: s.advance,
      hidden: s.hidden,
      transition: approximated(s.transition) ? 'fade' : s.transition,
    });
    expect(restored.slides[i].items[0]).toMatchObject({ text: 'Growth', kind: 'ellipse' });
  }
});
it('keeps hidden slides out of normal playback and finishes click builds before looping', () => {
  const d = deck();
  d.slides = [slide(), { ...slide(), hidden: true }, slide()];
  const order = showOrder(d);
  expect(order).toEqual([0, 2]);
  expect(nextPosition(order, 1, 0, 1, true)).toEqual({ position: 1, step: 1 });
  expect(nextPosition(order, 1, 1, 1, true)).toEqual({ position: 0, step: 0 });
  expect(nextPosition(order, 1, 1, 1, false)).toBeUndefined();
  for (const advance of [0, -2, 3601, '100'])
    expect(() => readDeck(JSON.stringify({ ...d, slides: [{ ...slide(), advance }] }))).toThrow();
});
it('writes standards-namespaced ODP with uncompressed first mimetype, notes, Unicode, images, and editable tables', () => {
  const d = deck('Local');
  const first = d.slides[0];
  const src =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aWQAAAAASUVORK5CYII=';
  first.background = '#f1faff';
  first.notes = 'Line 1\nLine 2 <&>';
  first.items = [
    { ...item(), text: 'தமிழ்  café\t<&>\nTest', bold: true, align: 'right', color: '#112233' },
    {
      ...item('table'),
      rows: [
        ['Name', '東京'],
        ['A', '123'],
      ],
    },
    { ...item('image'), src, text: 'Logo' },
  ];
  d.slides.push({ ...slide(), hidden: true });
  const snapshot = JSON.stringify(d);
  const bytes = odpExport(d);
  const view = new DataView(bytes);
  expect(view.getUint16(8, true)).toBe(0);
  expect(strFromU8(new Uint8Array(bytes, 30, 8))).toBe('mimetype');
  const zip = unzipSync(new Uint8Array(bytes));
  expect(strFromU8(zip.mimetype)).toBe(odpMime);
  const doc = xmlDocument(strFromU8(zip['content.xml']));
  expect(
    doc.getElementsByTagNameNS('urn:oasis:names:tc:opendocument:xmlns:drawing:1.0', 'page'),
  ).toHaveLength(2);
  expect(doc.documentElement.lookupNamespaceURI('fo')).toBe(
    'urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0',
  );
  const restored = fromOdp(zip, 'Local.odp');
  expect(restored.slides[0]).toMatchObject({ background: first.background, notes: first.notes });
  expect(restored.slides[0].items[0]).toMatchObject({
    text: first.items[0].text,
    bold: true,
    align: 'right',
    color: '#112233',
  });
  expect(restored.slides[0].items[1].rows).toEqual(first.items[1].rows);
  expect(restored.slides[0].items[2]).toMatchObject({ src, text: 'Logo' });
  expect(restored.slides[1].hidden).toBe(true);
  expect(JSON.stringify(d)).toBe(snapshot);
});
it('refuses lossy ODP exports and unsafe or unbounded ODP inputs', () => {
  const d = deck();
  for (const kind of ['video', 'audio', 'chart'] as const) {
    d.slides[0].items = [item(kind)];
    expect(() => odpExport(d)).toThrow();
  }
  const raw = unzipSync(new Uint8Array(odpExport(deck('Sample'))));
  const xml = strFromU8(raw['content.xml']);
  for (const replacement of [
    '<text:s text:c="99999999"/>',
    '<draw:image xlink:href="https://example.com/a.png"/>',
  ]) {
    expect(() =>
      fromOdp({ ...raw, 'content.xml': strToU8(xml.replace('Sample', replacement)) }, 'Bad.odp'),
    ).toThrow();
  }
});
it('keeps simultaneous and sequential click groups on the right objects in both editable exports', async () => {
  const { buildCues, clickSteps } = await import('../src/features/slides/animation');
  const d = deck();
  const s = d.slides[0];
  s.items = (['click', 'with', 'after', 'click'] as const).map((trigger, i) => ({
    ...item(),
    text: 'Object ' + i,
    animation: { effect: 'iris' as const, trigger, duration: 1, delay: 0.25, order: i },
  }));
  const starts = [...buildCues(s).values()];
  expect(starts.map((c) => [c.step, c.start])).toEqual([
    [1, 0.25],
    [1, 0.5],
    [1, 1.75],
    [2, 0.25],
  ]);
  s.items.reverse();
  const pptx = fromPptx(unzipSync(new Uint8Array(await pptxExport(d))), 'Click.pptx');
  const odp = fromOdp(unzipSync(new Uint8Array(odpExport(d))), 'Click.odp');
  for (const copy of [pptx, odp]) {
    const restored = copy.slides[0];
    expect(clickSteps(restored)).toBe(2);
    expect([...buildCues(restored).values()]).toEqual(starts);
    expect(restored.items.map((o) => o.animation?.order)).toEqual([3, 2, 1, 0]);
    expect(restored.items.every((o) => o.animation?.effect === 'fade')).toBe(true);
  }
});
it('refuses export before expanding an oversized repeated master', async () => {
  const d = deck();
  d.slides = Array.from({ length: 100 }, () => slide());
  d.master = [{ ...item('image'), src: 'data:image/png;base64,' + 'A'.repeat(400000) }];
  expect(() => odpExport(d)).toThrow('Repeating the master');
  await expect(pptxExport(d)).rejects.toThrow('Repeating the master');
});
