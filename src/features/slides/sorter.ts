import { readDeck, type Deck, type Slide } from './model';

export type Action = 'hide' | 'show' | 'duplicate' | 'delete' | { before: number };
export function sortSlides(d: Deck, selected: Set<string>, action: Action) {
  const slides = d.slides,
    chosen = slides.filter((s) => selected.has(s.id));
  if (!chosen.length) throw new Error('Select at least one slide.');
  if (new Set(slides.map((s) => s.id)).size !== slides.length)
    throw new Error('Slide identifiers must be unique to edit a group.');
  const rest = slides.filter((s) => !selected.has(s.id));
  const result = (list: Slide[], ids = selected) => ({ deck: { ...d, slides: list }, ids });
  switch (action) {
    case 'hide':
    case 'show':
      return result(
        slides.map((s) => (selected.has(s.id) ? { ...s, hidden: action === 'hide' } : s)),
      );
    case 'delete':
      if (!rest.length) throw new Error('Keep at least one slide.');
      return result(rest, new Set<string>());
    case 'duplicate': {
      if (slides.length + chosen.length > 100)
        throw new Error('A presentation supports up to 100 slides.');
      const copies = chosen.map((s) => ({
        ...s,
        id: crypto.randomUUID(),
        name: s.name + ' copy',
        items: s.items.map((o) => ({ ...o, id: crypto.randomUUID() })),
      }));
      const index = slides.indexOf(chosen[chosen.length - 1]) + 1;
      return result(
        [...slides.slice(0, index), ...copies, ...slides.slice(index)],
        new Set(copies.map((s) => s.id)),
      );
    }
    default: {
      const target = slides[action.before];
      const index = target ? rest.indexOf(target) : rest.length;
      if (
        index < 0 ||
        action.before < 0 ||
        action.before > slides.length ||
        !Number.isInteger(action.before)
      )
        throw new Error('Choose an unselected slide as the destination.');
      return result([...rest.slice(0, index), ...chosen, ...rest.slice(index)]);
    }
  }
}
export function selectionCopy(deck: Deck, ids: Set<string>) {
  const slides = deck.slides.filter((s) => ids.has(s.id));
  const copy = { ...deck, id: crypto.randomUUID(), name: deck.name + ' selection', slides };
  readDeck(JSON.stringify(copy));
  return copy;
}
