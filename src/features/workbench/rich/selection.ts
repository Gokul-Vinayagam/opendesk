import type { Draft } from '../draft';
// DOM selections use UTF-16, while draft identifiers count Unicode code points.
export function offset(text: string, n: number) {
  if (
    n > 0 &&
    n < text.length &&
    /[\uD800-\uDBFF]/.test(text[n - 1]) &&
    /[\uDC00-\uDFFF]/.test(text[n])
  )
    throw Error('Select complete characters.');
  return Array.from(text.slice(0, n)).length;
}
export function remap(before: Draft, after: Draft, start: number, end: number) {
  const positions = new Map<string, number>();
  let position = 0,
    i = 0;
  for (const c of after.text) {
    positions.set(after.keys[i++], position);
    position += c.length;
  }
  const at = (p: number) => Array.from(before.text.slice(0, p)).length;
  const left = (k: number) => {
    while (k > 0) {
      const key = before.keys[--k],
        pos = positions.get(key);
      if (pos !== undefined) return pos + (after.text.codePointAt(pos)! > 65535 ? 2 : 1);
    }
    return 0;
  };
  if (start === end) {
    const caret = left(at(start));
    return [caret, caret] as const;
  }
  const stop = at(end);
  let from = at(start);
  while (from < stop && !positions.has(before.keys[from])) from++;
  const lo = from === stop ? left(stop) : positions.get(before.keys[from])!;
  return [lo, Math.max(lo, left(stop))] as const;
}
