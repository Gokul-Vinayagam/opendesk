import type { Deck, Slide } from './model';
export function visibleSlide(d: Deck, s: Slide): Slide {
  return {
    ...s,
    items: [
      ...(s.hideMaster ? [] : (d.master ?? []).map((o) => ({ ...o, id: 'master:' + o.id }))),
      ...s.items,
    ],
  };
}
export function promoteToMaster(d: Deck, slideId: string, itemId: string): Deck {
  const s = d.slides.find((s) => s.id === slideId),
    o = s?.items.find((o) => o.id === itemId);
  if (!o) throw new Error('Select a slide object first.');
  if ((d.master?.length ?? 0) >= 100) throw new Error('A master supports up to 100 objects.');
  return {
    ...d,
    master: [...(d.master ?? []), o],
    slides: d.slides.map((s) =>
      s.id === slideId
        ? { ...s, hideMaster: false, items: s.items.filter((o) => o.id !== itemId) }
        : s,
    ),
  };
}
