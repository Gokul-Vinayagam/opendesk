import type { PageSetup } from '../../writer/model';
import type { Sheet } from '../../sheets/model';
import type { Deck, Slide, Item } from '../../slides/model';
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

// Object order is independently selectable when the identities still match.
export function slideChoices(
  r: Review,
  a: Slide,
  b: Slide,
  label: string,
  describe: (items: Item[]) => string,
) {
  const byId = new Map(b.items.map((o) => [o.id, o]));
  if (
    a.id !== b.id ||
    a.items.length !== b.items.length ||
    new Set(a.items.map((o) => o.id)).size !== a.items.length ||
    a.items.some((o) => byId.get(o.id)?.kind !== o.kind)
  )
    return;
  const { items, notes, comments, ...settings } = a;
  const { items: incoming, notes: n, comments: c, ...next } = b;
  const out = choose(r, label + ' · Design and timing', settings, next);
  const speaker = choose(r, label + ' · Speaker notes', notes, n);
  const discussion = choose(r, label + ' · Comments', comments, c);
  const positions = new Map(items.map((o, i) => [o.id, i + 1]));
  const order = incoming.map((o) => positions.get(o.id)!);
  const reorder =
    order.some((v, i) => v !== i + 1) &&
    r.add(label + ' · Layer order', Array.from(positions.values()).join(' → '), order.join(' → '), [
      'back to front',
    ]);
  const picked = items.map((o, i) => {
    const alt = byId.get(o.id)!;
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
  });
  return {
    ...out,
    notes: speaker,
    comments: discussion,
    items: reorder ? order.map((i) => picked[i - 1]) : picked,
  };
}

export function slideSetup(r: Review, a: Deck, b: Deck) {
  const frame = (s: Deck) => ({
    widthInches: s.widthInches,
    heightInches: s.heightInches,
    restoreFrame: s.restoreFrame,
  });
  Object.assign(a, choose(r, 'Slide size and frame', frame(a), frame(b)));
  a.printStyle = choose(r, 'Handout settings', a.printStyle, b.printStyle);
}
export function sheetSetup(r: Review, a: Sheet, b: Sheet) {
  if (a.rows !== b.rows || a.cols !== b.cols || b.protected) return;
  const view = (s: Sheet) => ({ freeze: s.freeze, freezeCols: s.freezeCols, widths: s.widths });
  const printing = (s: Sheet) => ({
    landscape: s.landscape,
    paper: s.paper,
    printArea: s.printArea,
  });
  const checks = (s: Sheet) => ({ rules: s.rules, conditions: s.conditions });
  for (const [name, extract] of [
    ['Widths and frozen panes', view],
    ['Print settings', printing],
    ['Validation and conditional formatting', checks],
  ] as const) {
    Object.assign(
      a,
      choose<Record<string, unknown>>(r, a.name + ' · ' + name, extract(a), extract(b)),
    );
  }
}
