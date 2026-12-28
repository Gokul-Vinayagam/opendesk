import { it, expect } from 'vitest';
import { deck, slide, item, readDeck } from '../src/features/slides/model';
import { findText, replaceText } from '../src/features/slides/find';

it('uses original offsets after Unicode case folding, literal punctuation and replacement strings', () => {
  const d = deck('İ 🌱 A+[b] and a+[B]');
  const q = 'A+[b]';
  const { hits } = findText(d, q);
  expect(hits.map((h) => h.start)).toEqual([5, 15]);
  expect(findText(d, q, { matchCase: true }).hits).toHaveLength(1);
  expect(replaceText(d, hits, '$&').slides[0].items[0].text).toBe('İ 🌱 $& and $&');
  expect(d.slides[0].items[0].text).toBe('İ 🌱 A+[b] and a+[B]');
});
it('respects Unicode word boundaries, combining marks, slide scope, hidden slides and private notes', () => {
  const d = deck('café caféine _café தமிழ் தமிழ்நாடு');
  const s = { ...slide(), name: 'Café', notes: 'café', hidden: true };
  d.slides.push(s);
  expect(findText(d, 'தமிழ்', { whole: true }).hits).toHaveLength(1);
  expect(findText(d, 'தமி', { whole: true }).hits).toHaveLength(0);
  expect(findText(d, 'café', { whole: true }).hits).toHaveLength(1);
  const { hits } = findText(d, 'café', { whole: true, notes: true, hidden: true, only: s.id });
  expect(hits.map((h) => h.field.key)).toEqual(['name', 'notes']);
  const next = replaceText(d, hits, '');
  expect(next.slides[1]).toMatchObject({ name: '', notes: '', hidden: true });
  expect(next.slides[0]).toBe(d.slides[0]);
});
it('edits tables and chart labels without modifying numbers, master objects or the source', () => {
  const d = deck('Report');
  const rows = [
    ['Year', '20'],
    ['20', '20'],
  ];
  d.slides[0].items = [
    { ...item('table'), rows },
    { ...item('chart'), rows, text: '20' },
  ];
  d.master = [{ ...item(), text: '20' }];
  const { hits } = findText(d, '20');
  expect(hits).toHaveLength(6);
  const next = readDeck(JSON.stringify(replaceText(d, hits, 'Next')));
  expect(next.slides[0].items[0].rows).toEqual([
    ['Year', 'Next'],
    ['Next', 'Next'],
  ]);
  expect(next.slides[0].items[1]).toMatchObject({
    text: 'Next',
    rows: [
      ['Year', 'Next'],
      ['Next', '20'],
    ],
  });
  expect(next.master).toEqual(d.master);
  expect(rows[1]).toEqual(['20', '20']);
});
it('bounds results and rejects oversized edits atomically', () => {
  const d = deck('x');
  d.slides[0].items.push({ ...item('table'), rows: [['x'.repeat(2000)]] });
  const before = JSON.stringify(d);
  expect(() => replaceText(d, findText(d, 'x').hits, 'xx')).toThrow('Shorten');
  expect(JSON.stringify(d)).toBe(before);
  d.slides[0].items[0].text = 'x'.repeat(10000);
  const { limit, hits } = findText(d, 'x');
  expect(limit).toBe(true);
  expect(hits.length).toBe(5000);
});
