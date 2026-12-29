import { currentRuns, type Run } from '../converter/richText';
import type { Item } from './model';
export function paintText(o: Item, from: number, to: number, patch: Partial<Omit<Run, 'text'>>) {
  if (!(from >= 0 && to <= o.text.length && to > from)) throw Error('Select the text to format.');
  const out: Run[] = [];
  let pos = 0;
  for (const r of currentRuns(o) ?? [{ text: o.text }]) {
    const start = Math.max(0, from - pos),
      end = Math.min(r.text.length, to - pos);
    if (end <= start) out.push(r);
    else {
      if (start) out.push({ ...r, text: r.text.slice(0, start) });
      out.push({ ...r, ...patch, text: r.text.slice(start, end) });
      if (end < r.text.length) out.push({ ...r, text: r.text.slice(end) });
    }
    pos += r.text.length;
  }
  if (out.length > 2048) throw Error('Too many styles. Choose a smaller text box.');
  return out;
}
