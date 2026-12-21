import { it, expect } from 'vitest';
import { deck, item, slide, readDeck } from '../src/features/slides/model';
import { customDeck } from '../src/features/slides/desk/custom';
import { arrange } from '../src/features/slides/desk/layout';
import { safeLink } from '../src/features/slides/desk/extras';
import { listText, look } from '../src/features/slides/desk/format';
import { recoverPpt } from '../src/features/slides/desk/legacy';
import { pptxExport } from '../src/features/slides/pptxExport';
import { fromPptx } from '../src/features/slides/import';
import { unzipSync, strFromU8 } from 'fflate';
import { legacyBytes } from './legacyDeck';
it('reads current binary PPT text in a compound file without resurrecting removed slides', () => {
  const d = recoverPpt(legacyBytes(), 'report.ppt');
  expect(d.slides).toHaveLength(1);
  expect(d.slides[0].items.map((n) => n.text)).toEqual(['தமிழ் report', 'Budget']);
  expect(JSON.stringify(d)).not.toContain('deleted');
  expect(() => recoverPpt(legacyBytes(true), 'x.ppt')).toThrow(/Encrypted/);
  expect(() => recoverPpt(new Uint8Array(15), 'x.ppt')).toThrow();
});
it('round trips text styling, links and click policy in PPTX but keeps review private', async () => {
  const d = deck('Report');
  const s = d.slides[0];
  s.noClick = true;
  s.comments = [{ author: 'Jo', id: 'a', text: 'Private question' }];
  Object.assign(s.items[0], {
    underline: true,
    italic: true,
    strike: true,
    tracking: 2,
    link: 'https://example.org/page',
  });
  const files = unzipSync(new Uint8Array(await pptxExport(d)));
  const xml = strFromU8(files['ppt/slides/slide1.xml']);
  expect(xml).not.toContain('Private question');
  expect(xml).toContain('advClick="0"');
  const p = fromPptx(files, 'test.pptx').slides[0];
  expect(p.noClick).toBe(true);
  expect(p.items[0]).toMatchObject({
    underline: true,
    italic: true,
    strike: true,
    tracking: 2,
    link: 'https://example.org/page',
  });
});
it('rejects unsafe actions and malformed annotations when opening local decks', () => {
  const d = deck();
  for (const link of [
    'javascript:alert(1)',
    'file:///foo',
    'https://x:password@example.org',
    'data:text/html,test',
  ]) {
    expect(safeLink(link)).toBe(false);
    d.slides[0].items[0].link = link;
    expect(() => readDeck(JSON.stringify(d))).toThrow();
  }
  delete d.slides[0].items[0].link;
  expect(() =>
    readDeck(JSON.stringify({ ...d, slides: [{ ...d.slides[0], comments: [null] }] })),
  ).toThrow();
});
it('keeps content, actions and identities across layout and format changes', () => {
  const s = slide(),
    v = item(),
    w = item(),
    b = item('rect');
  s.items = [v, w, b];
  const next = arrange(s, 'Two columns');
  expect(next.items).toContain(b);
  expect(next.items.find((a) => a.id === w.id)).toMatchObject({ text: w.text });
  expect(next.items.length).toBe(4);
  expect(listText(listText('A\nB', true), true)).toBe('A\nB');
  expect(look({ ...v, underline: true })).toMatchObject({ underline: true });
  expect(look(v)).not.toHaveProperty('text');
});
it('custom shows retain the requested order and omit removed and hidden pages', () => {
  const d = deck();
  d.slides.push({ ...slide(), hidden: true }, slide());
  const [a, b, c] = d.slides;
  expect(customDeck(d, [c.id, 'gone', b.id, a.id]).slides).toEqual([c, a]);
  expect(d.slides).toHaveLength(3);
});
it('relinks slide actions after an exported deck is reopened with new IDs', async () => {
  const d = deck();
  const other = slide();
  d.slides.push(other);
  d.slides[0].items[0].jump = other.id;
  d.slides[0].items[0].leading = 1.5;
  const data = unzipSync(new Uint8Array(await pptxExport(d)));
  const restored = fromPptx(data, 'nav.pptx');
  expect(restored.slides[0].items[0].jump).toBe(restored.slides[1].id);
  expect(restored.slides[0].items[0].leading).toBe(1.5);
});
it('exports editable preset shapes instead of substituting rectangles', async () => {
  const d = deck();
  const { paths, isGeometry } = await import('../src/features/slides/desk/shapes');
  const names = Object.keys(paths).filter(isGeometry);
  d.slides[0].items = names.map((shape) => ({ ...item('rect'), shape }));
  const reopened = fromPptx(unzipSync(new Uint8Array(await pptxExport(d))), 'shapes.pptx');
  expect(reopened.slides[0].items.map((o) => o.shape)).toEqual(names);
});
