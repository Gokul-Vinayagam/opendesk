import { it, expect } from 'vitest';
import { fromTemplate } from '../src/features/slides/templates';
import { sortSlides, selectionCopy } from '../src/features/slides/sorter';
it('moves a disjoint selection in deck order and copies with notes, visibility and master intact', () => {
  const d = fromTemplate('Project proposal');
  const [a, b, c, f] = d.slides;
  d.master = [a.items[0]];
  a.notes = 'Private speaker notes';
  const chosen = new Set([c.id, a.id]);
  const move = sortSlides(d, chosen, { before: 4 });
  expect(move.deck.slides).toEqual([b, f, a, c]);
  const { deck: hidden } = sortSlides(move.deck, chosen, 'hide');
  const copy = selectionCopy(hidden, chosen);
  expect(copy.id).not.toBe(d.id);
  expect(copy.master).toEqual(d.master);
  expect(copy.slides).toEqual([
    { ...a, hidden: true },
    { ...c, hidden: true },
  ]);
  expect(sortSlides(hidden, chosen, 'show').deck.slides[2].hidden).toBe(false);
  expect(d.slides).toEqual([a, b, c, f]);
  expect(a.hidden).toBeFalsy();
});
it('duplicates with fresh identities, keeps originals and refuses invalid group operations', () => {
  const d = fromTemplate('Lesson plan');
  const ids = new Set(d.slides.map((s) => s.id));
  const copied = sortSlides(d, ids, 'duplicate');
  expect(copied.deck.slides).toHaveLength(8);
  expect(copied.deck.slides[4].items[0].id).not.toEqual(d.slides[0].items[0].id);
  expect(sortSlides(copied.deck, copied.ids, 'delete').deck).toEqual(d);
  expect(() => sortSlides(d, ids, 'delete')).toThrow('Keep at least');
  expect(() => sortSlides(d, ids, { before: 2 })).toThrow('unselected');
  const big = {
    ...d,
    slides: Array.from({ length: 100 }, (_, i) => ({ ...d.slides[0], id: String(i) })),
  };
  expect(() => sortSlides(big, new Set(['3']), 'duplicate')).toThrow('100 slides');
});
