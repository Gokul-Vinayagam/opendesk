import { styledEdit } from './editRuns';
import escapeStringRegexp from 'escape-string-regexp';
import type { Deck } from './model';

export type Options = {
  matchCase?: boolean;
  whole?: boolean;
  notes?: boolean;
  hidden?: boolean;
  only?: string;
};
type Field = {
  slide: number;
  item?: number;
  cell?: [number, number];
  key: 'name' | 'notes' | 'text' | 'cell';
  value: string;
  label: string;
};
export type Hit = { field: Field; start: number; end: number };

function* fields(d: Deck, options: Options): Generator<Field> {
  for (const [slide, s] of d.slides.entries()) {
    if (options.only && s.id !== options.only) continue;
    if (s.hidden && !options.hidden) continue;
    yield { slide, key: 'name', value: s.name, label: 'Slide name' };
    for (const [item, o] of s.items.entries()) {
      if (['text', 'rect', 'ellipse', 'chart'].includes(o.kind))
        yield {
          slide,
          item,
          key: 'text',
          value: o.text,
          label: o.kind === 'chart' ? 'Chart title' : 'Slide text',
        };
      if (!o.rows || (o.kind !== 'table' && o.kind !== 'chart')) continue;
      for (const [r, row] of o.rows.entries()) {
        for (const [c, value] of row.entries()) {
          if (!value || (o.kind === 'chart' && r && c)) continue;
          yield {
            slide,
            item,
            key: 'cell',
            cell: [r, c],
            value,
            label:
              (o.kind === 'chart' ? 'Chart label' : 'Table') +
              ' · row ' +
              (r + 1) +
              ', column ' +
              (c + 1),
          };
        }
      }
    }
    if (options.notes) yield { slide, key: 'notes', value: s.notes, label: 'Speaker notes' };
  }
}

export function findText(d: Deck, query: string, options: Options = {}) {
  const hits: Hit[] = [];
  if (!query) return { hits, limit: false };
  const word = '[\\p{L}\\p{N}\\p{M}_]';
  const pattern = escapeStringRegexp(query);
  const re = new RegExp(
    options.whole ? '(?<!' + word + ')' + pattern + '(?!' + word + ')' : pattern,
    options.matchCase ? 'gu' : 'giu',
  );
  for (const field of fields(d, options)) {
    if (!field.value) continue;
    for (const match of field.value.matchAll(re)) {
      if (hits.length === 5000) return { hits, limit: true };
      hits.push({ field, start: match.index, end: match.index + match[0].length });
    }
  }
  return { hits, limit: false };
}

// Hits are in reading order. Rebuild each changed value once, without interpreting $ substitutions.
export function replaceText(d: Deck, hits: Hit[], replacement: string) {
  const slides = d.slides.slice();
  const groups = new Map<Field, Hit[]>();
  for (const hit of hits) {
    const group = groups.get(hit.field);
    if (group) group.push(hit);
    else groups.set(hit.field, [hit]);
  }
  for (const [field, matches] of groups) {
    const { slide, key, value, item, cell } = field;
    const limit = cell ? 2000 : 32767;
    if (matches.reduce((n, h) => n + replacement.length - (h.end - h.start), value.length) > limit)
      throw new Error(
        'Slide ' +
          (slide + 1) +
          ' · ' +
          field.label +
          ' exceeds ' +
          limit.toLocaleString() +
          ' characters. Shorten the replacement.',
      );
    let offset = 0,
      next = '';
    for (const { start, end } of matches) {
      next += value.slice(offset, start) + replacement;
      offset = end;
    }
    next += value.slice(offset);
    const original = d.slides[slide];
    if (slides[slide] === original) slides[slide] = { ...original, items: original.items.slice() };
    const s = slides[slide];
    if (key === 'name' || key === 'notes') s[key] = next;
    else if (item !== undefined) {
      if (s.items[item] === original.items[item]) s.items[item] = { ...s.items[item] };
      const obj = s.items[item];
      if (cell && obj.rows) {
        if (obj.rows === original.items[item].rows) obj.rows = obj.rows.map((row) => row.slice());
        obj.rows[cell[0]][cell[1]] = next;
      } else {
        if (obj.runs) {
          let previous = obj.text;
          for (const { start, end } of matches.slice().reverse()) {
            const text = previous.slice(0, start) + replacement + previous.slice(end);
            obj.runs = styledEdit({ text: previous, runs: obj.runs }, text);
            previous = text;
          }
        }
        obj.text = next;
      }
    }
  }
  return { ...d, slides };
}
