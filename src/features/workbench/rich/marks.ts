import type { Draft, Edit } from '../draft';
// Each range uses Unicode character positions within one insertion, never screen offsets.
export type Span = [origin: string, offset: number, length: number, mask: number, value: number];
export const flags = { bold: 1, italic: 2, underline: 4, strike: 8, highlight: 16, heading: 32 };
export const all = 63;
export function appendSpan(ranges: Span[], key: string, mask: number, value: number) {
  const [id, at] = key.split(':'),
    offset = Number(at);
  const last = ranges.at(-1);
  if (
    last &&
    last[0] === id &&
    last[1] + last[2] === offset &&
    last[3] === mask &&
    last[4] === value
  )
    last[2]++;
  else ranges.push([id, offset, 1, mask, value]);
}
export function applyStyles(
  edit: Edit,
  letters: Map<string, string>,
  styles: Map<string, number>,
  budget: { remaining: number },
) {
  if (!edit.styles) return;
  const inserted = !!(edit.text || edit.remove.length);
  for (const span of edit.styles) {
    if (!Array.isArray(span) || span.length !== 5) throw Error('Invalid format range.');
    const [id, offset, length, mask, value] = span;
    if (
      typeof id !== 'string' ||
      id.length !== 46 ||
      (inserted && id !== edit.id) ||
      ![offset, length, mask, value].every(Number.isSafeInteger) ||
      offset < 0 ||
      offset > 50000 ||
      length < 1 ||
      length > 50000 ||
      mask < 1 ||
      mask > all ||
      value < 0 ||
      value > all ||
      (value & mask) !== value
    )
      throw Error('Invalid formatting.');
    budget.remaining -= length;
    if (budget.remaining < 0)
      throw Error('Formatting history full. Save a Writer copy and start another draft.');
    for (let i = offset; i < offset + length; i++) {
      const key = id + ':' + i;
      if (!letters.has(key)) throw Error('Unknown formatting target.');
      styles.set(key, ((styles.get(key) ?? 0) & ~mask) | value);
    }
  }
}
export function styleRange(base: Draft, edit: Edit, start: number, end: number, mask: number) {
  const chars = Array.from(base.text);
  if (start < 0 || end > chars.length || end < start) throw Error('Select text again.');
  if (mask === flags.heading) {
    while (start && chars[start - 1] !== '\n') start--;
    if (end === start || chars[end - 1] !== '\n')
      while (end < chars.length && chars[end] !== '\n') end++;
  }
  const keys = base.keys.slice(start, end).filter((_, i) => chars[start + i] !== '\n');
  if (!keys.length) throw Error('Select draft text to format first.');
  const value =
    mask === all || keys.every((k) => ((base.styles.get(k) ?? 0) & mask) === mask) ? 0 : mask;
  const styles: Span[] = [];
  for (const k of keys)
    if (((base.styles.get(k) ?? 0) & mask) !== value) appendSpan(styles, k, mask, value);
  if (!styles.length) throw Error('No formatting to clear.');
  return { ...edit, styles };
}
export function styleInsert(edit: Edit, bits: number[]) {
  const styles: Span[] = [];
  bits.forEach((b, i) => {
    if (b) appendSpan(styles, edit.id + ':' + i, all, b);
  });
  return styles.length ? { ...edit, styles } : edit;
}
export function inherit(base: Draft, edit: Edit, at: number, removed: number) {
  if (!edit.text || !base.styles.size) return edit;
  const chars = Array.from(base.text);
  const pos = removed ? at : at && chars[at - 1] !== '\n' ? at - 1 : at;
  let bits = base.styles.get(base.keys[pos]) ?? 0;
  for (let i = at + 1; i < at + removed && bits; i++) bits &= base.styles.get(base.keys[i]) ?? 0;
  if (!bits) return edit;
  return styleInsert(
    edit,
    Array.from(edit.text, (c) => {
      if (c === '\n') bits = 0;
      return bits;
    }),
  );
}
export function undoStyles(base: Draft, old: Draft, index: number, undo: Edit) {
  const edit = base.edits[index];
  const affected = new Map<string, number>();
  for (const [id, start, n, mask] of edit.styles ?? [])
    for (let i = start; i < start + n; i++) {
      const key = id + ':' + i;
      affected.set(key, (affected.get(key) ?? 0) | mask);
    }
  const fail = () => {
    throw Error('This formatting overlaps a newer change. Review a saved version instead.');
  };
  for (const later of base.edits.slice(index + 1)) {
    for (const [id, start, n, mask] of later.styles ?? [])
      for (let i = start; i < start + n; i++) if ((affected.get(id + ':' + i) ?? 0) & mask) fail();
  }
  const live = new Set(base.keys),
    styles: Span[] = [];
  for (const [key, mask] of affected) {
    if (!live.has(key)) fail();
    appendSpan(styles, key, mask, (old.styles.get(key) ?? 0) & mask);
  }
  return { ...undo, styles };
}
