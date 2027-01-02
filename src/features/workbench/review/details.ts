import type { PageSetup } from '../../writer/model';
import type { Slide, Item } from '../../slides/model';
import type { Review } from './plan';

function choose<T>(r: Review, label: string, a: T, b: T) {
  const x = JSON.stringify(a) ?? '',
    y = JSON.stringify(b) ?? '';
  return x !== y && r.add(label, x, y) ? b : a;
}
export function pageChoices(r: Review, a: PageSetup, b: PageSetup) {
  const { header, footer, first, even, ...layout } = a;
  const { header: h, footer: f, first: start, even: alternate, ...next } = b;
  return {
    ...choose(r, 'Paper, layout and numbering', layout, next),
    header: choose(r, 'Default header', header, h),
    footer: choose(r, 'Default footer', footer, f),
    first: choose(r, 'First page header and footer', first, start),
    even: choose(r, 'Even page header and footer', even, alternate),
  };
}

// Keep structural replacements atomic when the identity or order changed.
export function slideChoices(
  r: Review,
  a: Slide,
  b: Slide,
  label: string,
  describe: (items: Item[]) => string,
) {
  if (
    a.id !== b.id ||
    a.items.length !== b.items.length ||
    new Set(a.items.map((o) => o.id)).size !== a.items.length ||
    a.items.some((o, i) => o.id !== b.items[i].id || o.kind !== b.items[i].kind)
  )
    return;
  const { items, notes, comments, ...settings } = a;
  const { items: incoming, notes: n, comments: c, ...next } = b;
  const out = choose(r, label + ' · Design and timing', settings, next);
  const speaker = choose(r, label + ' · Speaker notes', notes, n);
  const discussion = choose(r, label + ' · Comments', comments, c);
  return {
    ...out,
    notes: speaker,
    comments: discussion,
    items: items.map((o, i) => {
      const alt = incoming[i];
      if (JSON.stringify(o) === JSON.stringify(alt)) return o;
      const before = describe([o]),
        after = describe([alt]);
      return r.add(
        label + ' · Object ' + (i + 1),
        before,
        after,
        before === after ? ['format or media'] : [],
      )
        ? alt
        : o;
    }),
  };
}
