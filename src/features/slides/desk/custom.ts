import type { Deck } from '../model';
export function customDeck(d: Deck, ids: string[]) {
  const pages = new Map(d.slides.filter((s) => !s.hidden).map((s) => [s.id, s]));
  return { ...d, slides: ids.flatMap((id) => pages.get(id) ?? []) };
}
