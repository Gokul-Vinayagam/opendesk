import { applyStyles, inherit, styleRange, type Span } from './rich/marks';
// Character IDs remain stable when surrounding text changes. Concurrent inserts
// after the same character use descending logical time and an actor tie-break.
export interface Edit {
  styles?: Span[];
  id: string;
  after: string;
  text: string;
  remove: [string, number, number][];
  author: string;
}
export interface Draft {
  styles: Map<string, number>;
  edits: Edit[];
  text: string;
  keys: string[];
}
const fail = (): never => {
  throw Error('Invalid shared draft history. No changes applied.');
};
const full = (): never => {
  throw Error('Draft history limit reached. Save a copy and start a fresh room.');
};
export function combine(...sources: Edit[][]): Draft {
  const known = new Map<string, Edit>();
  let chars = 0,
    spans = 0;
  for (const batch of sources) {
    if (!Array.isArray(batch) || batch.length > 5000) fail();
    for (const e of batch) {
      if (
        !e ||
        typeof e.id !== 'string' ||
        !/^\d{9}-[a-f0-9-]{36}$/.test(e.id) ||
        typeof e.text !== 'string' ||
        typeof e.after !== 'string' ||
        e.after.length > 55 ||
        typeof e.author !== 'string' ||
        e.author.length > 40 ||
        !Array.isArray(e.remove) ||
        e.remove.length > 5000 ||
        (e.styles !== undefined &&
          (!Array.isArray(e.styles) || !e.styles.length || e.styles.length > 5000))
      )
        fail();
      const old = known.get(e.id);
      const item: Edit = {
        id: e.id,
        text: e.text,
        author: e.author,
        ...(e.styles ? { styles: e.styles } : {}),
        after: e.after,
        remove: e.remove,
      };
      if (old) {
        if (JSON.stringify(item) !== JSON.stringify(old)) fail();
        continue;
      }
      chars += item.text.length;
      spans += item.remove.length + (item.styles?.length ?? 0);
      if (chars > 50000 || spans > 20000 || known.size >= 5000) full();
      known.set(item.id, item);
    }
  }
  const edits = [...known.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
  const hidden = new Set<string>(),
    next = new Map<string, string[]>(),
    letters = new Map<string, string>();
  const styles = new Map<string, number>(),
    budget = { remaining: 500000 };
  let count = 0;
  for (const edit of edits) {
    let parent = edit.after;
    if (parent && !letters.has(parent)) fail();
    for (const span of edit.remove) {
      if (!Array.isArray(span) || span.length !== 3) fail();
      const [origin, index, length] = span;
      if (
        typeof origin !== 'string' ||
        origin.length !== 46 ||
        !Number.isInteger(index) ||
        index < 0 ||
        !Number.isInteger(length) ||
        length <= 0
      )
        fail();
      count += length;
      if (count > 150000) full();
      for (let i = index; i < index + length; i++) {
        const key = origin + ':' + i;
        if (!letters.has(key)) fail();
        hidden.add(key);
      }
    }
    let i = 0;
    for (const character of edit.text) {
      const key = edit.id + ':' + i++;
      const children = next.get(parent) ?? [];
      children.push(key);
      next.set(parent, children);
      letters.set(key, character);
      parent = key;
    }
    applyStyles(edit, letters, styles, budget);
  }
  const keys: string[] = [],
    stack = [...(next.get('') ?? [])];
  while (stack.length) {
    const key = stack.pop()!;
    if (!hidden.has(key)) keys.push(key);
    for (const child of next.get(key) ?? []) stack.push(child);
  }
  return { styles, keys, edits, text: keys.map((k) => letters.get(k)).join('') };
}
export function emptyEdit(base: Draft, author: string): Edit {
  const clock = Number(base.edits.at(-1)?.id.slice(0, 9) ?? 0) + 1;
  if (clock > 999999999) full();
  return {
    id: String(clock).padStart(9, '0') + '-' + crypto.randomUUID(),
    after: '',
    text: '',
    remove: [],
    author,
  };
}
export function format(base: Draft, start: number, end: number, mask: number, author: string) {
  return styleRange(base, emptyEdit(base, author), start, end, mask);
}
export function revise(
  base: Draft,
  value: string,
  author: string,
  typing = false,
  caret?: number,
): Edit {
  const before = Array.from(base.text),
    after = Array.from(value);
  let start = 0,
    end = 0;
  while (
    start < before.length &&
    (caret === undefined || start < caret) &&
    before[start] === after[start]
  )
    start++;
  while (
    end < Math.min(before.length, after.length) - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  )
    end++;
  return replaceRange(
    base,
    start,
    before.length - end,
    after.slice(start, after.length - end).join(''),
    author,
    typing,
  );
}
export function replaceRange(
  base: Draft,
  start: number,
  stop: number,
  text: string,
  author: string,
  typing = true,
) {
  if (start < 0 || stop < start || stop > base.keys.length)
    throw Error('Select the current text again.');
  const remove: Edit['remove'] = [];
  for (const key of base.keys.slice(start, stop)) {
    const [origin, offset] = key.split(':');
    const span = remove.at(-1);
    if (span && span[0] === origin && span[1] + span[2] === Number(offset)) span[2]++;
    else remove.push([origin, Number(offset), 1]);
  }
  const edit = {
    ...emptyEdit(base, author),
    after: base.keys[start - 1] ?? '',
    text,
    remove,
  };
  return typing ? inherit(base, edit, start, stop - start) : edit;
}
