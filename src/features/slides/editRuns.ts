import { currentRuns, type Run } from '../converter/richText';
import type { Item } from './model';
export function styledEdit(item: Pick<Item, 'runs' | 'text'>, text: string) {
  const original = currentRuns(item);
  if (!original?.length || !text) return;
  const before = Array.from(item.text),
    after = Array.from(text);
  let start = 0,
    end = 0;
  while (start < before.length && before[start] === after[start]) start++;
  while (
    end < Math.min(before.length, after.length) - start &&
    before[before.length - end - 1] === after[after.length - end - 1]
  )
    end++;
  const left = before.slice(0, start).join('').length,
    right = item.text.length - (end ? before.slice(-end).join('').length : 0);
  const insert = after.slice(start, after.length - end).join('');
  const inherit = left === right && left ? left - 1 : left;
  let pos = 0;
  const result: Run[] = [];
  for (const r of original) {
    const next = pos + r.text.length;
    const change =
      r.text.slice(0, Math.max(0, left - pos)) +
      (pos <= inherit && inherit < next ? insert : '') +
      r.text.slice(Math.max(0, right - pos));
    if (change) result.push({ ...r, text: change });
    pos = next;
  }
  return result;
}
export function patchItem(o: Item, patch: Partial<Item>): Item {
  const updated = { ...o, ...patch };
  if (
    o.runs &&
    !('runs' in patch) &&
    ['text', 'fontSize', 'bold', 'italic', 'color', 'face', 'underline', 'strike'].some(
      (k) => k in patch,
    )
  ) {
    const runs = patch.text === undefined ? currentRuns(o) : styledEdit(o, patch.text);
    updated.runs = runs?.map((r) => ({
      ...r,
      ...('face' in patch ? { face: patch.face } : {}),
      ...('underline' in patch ? { underline: patch.underline } : {}),
      ...('strike' in patch ? { strike: patch.strike } : {}),
      ...('bold' in patch ? { bold: patch.bold } : {}),
      ...('italic' in patch ? { italic: patch.italic } : {}),
      ...('color' in patch ? { color: patch.color } : {}),
      ...('fontSize' in patch ? { size: patch.fontSize } : {}),
    }));
  }
  return updated;
}
