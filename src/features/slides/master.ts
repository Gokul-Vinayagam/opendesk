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
// External presentation formats flatten the shared master on each applicable page.
// Count references before copying media or building the expanded ZIP in memory.
export function checkExpandedDeck(d: Deck) {
  if (!d.master?.length) return;
  const repeated = d.slides.filter((s) => !s.hideMaster);
  if (!repeated.length) return;
  if (repeated.some((s) => s.items.length + d.master!.length > 200))
    throw new Error(
      'A slide would exceed 200 objects after including the master. Hide its master or save a native project.',
    );
  const extra = JSON.stringify(d.master).length * (repeated.length - 1);
  if (extra + JSON.stringify(d).length > 30_000_000)
    throw new Error(
      'Repeating the master would exceed the 30 MB project limit. Use a smaller master or save a native project.',
    );
}
