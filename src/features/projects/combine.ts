import { quote } from './describe';
import type { WriterDocument } from '../writer/model';
import type { Book, Cell } from '../sheets/model';
import type { Deck } from '../slides/model';

export type Native = WriterDocument | Book | Deck;
type Side = 'mine' | 'other';
export type Decisions = Record<number, Side>;
export type Difference = {
  label: string;
  before: string;
  mine: string;
  other: string;
  choice?: number;
  side?: Side;
};
function aligned(...groups: { id: string }[][]) {
  const ids = groups[0].map((g) => g.id);
  return (
    new Set(ids).size === ids.length &&
    groups.every(
      (group) => group.length === ids.length && group.every((item, i) => item.id === ids[i]),
    )
  );
}
// Resolve whole editable units. Never splice offsets into text runs or formula strings.
export function reconcile(base: Native, mine: Native, other: Native, decisions: Decisions = {}) {
  const entries: Difference[] = [];
  let conflicts = 0,
    count = 0;
  function pick<T>(label: string, a: T, b: T, c: T): T {
    const y = JSON.stringify(b),
      z = JSON.stringify(c);
    if (y === z) return b;
    const x = JSON.stringify(a);
    const side: Side | undefined = x === y ? 'other' : x === z ? 'mine' : undefined;
    const choice = side ? undefined : ++conflicts;
    if (conflicts > 100)
      throw Error('Over 100 conflicts. Compare the two saved files in split view.');
    count++;
    if (choice || entries.length < 100)
      entries.push({ label, before: quote(a), mine: quote(b), other: quote(c), choice, side });
    return (side ?? decisions[choice!]) === 'mine' ? b : c;
  }
  function build(): Native {
    if ('body' in base && 'body' in mine && 'body' in other) {
      const { content: a = [], ...shape } = base.body,
        { content: b = [], ...local } = mine.body,
        { content: c = [], ...remote } = other.body;
      const same =
        a.length === b.length &&
        b.length === c.length &&
        a.every((n, i) => n.type === b[i].type && n.type === c[i].type);
      const { header: h, footer: f, ...layout } = base.setup,
        { header: lh, footer: lf, ...ll } = mine.setup,
        { header: rh, footer: rf, ...rl } = other.setup;
      const content = same
        ? a.map((n, i) => pick('Block ' + (i + 1), n, b[i], c[i]))
        : pick('Document body', a, b, c);
      return {
        ...other,
        body: { ...pick('Document properties', shape, local, remote), content },
        setup: {
          ...pick('Page layout', layout, ll, rl),
          header: pick('Header', h, lh, rh),
          footer: pick('Footer', f, lf, rf),
        },
        attachments: pick('Attachments', base.attachments, mine.attachments, other.attachments),
      };
    }
    if ('sheets' in base && 'sheets' in mine && 'sheets' in other) {
      if (
        !aligned(base.sheets, mine.sheets, other.sheets) ||
        base.structureLocked !== mine.structureLocked ||
        base.structureLocked !== other.structureLocked
      )
        return pick(
          'Workbook structure',
          base,
          { ...mine, id: base.id, name: base.name },
          { ...other, name: base.name },
        );
      const sheets = base.sheets.map((sheet, i) => {
        const left = mine.sheets[i],
          right = other.sheets[i];
        const { cells: a, ...meta } = sheet,
          { cells: b, ...local } = left,
          { cells: c, ...remote } = right;
        if (
          sheet.protected ||
          left.protected ||
          right.protected ||
          sheet.pivot ||
          left.pivot ||
          right.pivot ||
          [left, right].some(
            (s) =>
              s.name !== sheet.name ||
              s.rows !== sheet.rows ||
              s.cols !== sheet.cols ||
              JSON.stringify(s.merges) !== JSON.stringify(sheet.merges),
          )
        )
          return pick(sheet.name, sheet, left, right);
        const cells: Record<string, Cell> = Object.create(null);
        for (const key of new Set([...Object.keys(a), ...Object.keys(b), ...Object.keys(c)])) {
          const value = pick(sheet.name + ' · ' + key, a[key], b[key], c[key]);
          if (value !== undefined) cells[key] = value;
        }
        return { ...pick(sheet.name + ' settings', meta, local, remote), cells };
      });
      return { ...other, sheets, names: pick('Named ranges', base.names, mine.names, other.names) };
    }
    if ('slides' in base && 'slides' in mine && 'slides' in other) {
      const { slides: a, ...meta } = base,
        { slides: b, ...local } = mine,
        { slides: c, ...remote } = other;
      const settings = pick(
        'Presentation settings',
        meta,
        { ...local, id: meta.id, name: meta.name },
        { ...remote, name: meta.name },
      );
      const slides = aligned(a, b, c)
        ? a.map((slide, i) => {
            const { items: x, notes: n, comments: d, ...before } = slide,
              { items: y, notes: m, comments: e, ...left } = b[i],
              { items: z, notes: o, comments: f, ...right } = c[i];
            const label = 'Slide ' + (i + 1);
            const items = aligned(x, y, z)
              ? x.map((o, j) => pick(label + ' · ' + o.kind + ' ' + (j + 1), o, y[j], z[j]))
              : pick(label + ' objects', x, y, z);
            return {
              ...pick(label + ' settings', before, left, right),
              notes: pick(label + ' notes', n, m, o),
              comments: pick(label + ' comments', d, e, f),
              items,
            };
          })
        : pick('Slide order and content', a, b, c);
      return { ...settings, slides };
    }
    throw Error('These versions use different project types.');
  }
  const doc = build();
  return { entries, count, conflicts, doc };
}
