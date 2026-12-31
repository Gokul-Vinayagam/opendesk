import { styleInsert, undoStyles } from './rich/marks';
import { combine, emptyEdit, type Draft, type Edit } from './draft';

const conflict = (): never => {
  throw Error('This edit overlaps another change. Save the earlier version as a copy instead.');
};
function deletedKeys(edit: Edit) {
  return edit.remove.flatMap(([id, start, count]) =>
    Array.from({ length: count }, (_, i) => id + ':' + (i + start)),
  );
}
// Character identities disambiguate repeated words and survive edits elsewhere.
// Require a contiguous replacement and reject concurrent deletes of the same text.
export function inverseEdit(current: Draft, index: number, author: string) {
  const edit = current.edits[index];
  if (!edit) return conflict();
  const old = combine(current.edits.slice(0, index));
  if (edit.styles && !edit.text && !edit.remove.length) {
    const undo = undoStyles(current, old, index, emptyEdit(current, author));
    return { undo, result: combine(current.edits, [undo]).text };
  }
  const removed = deletedKeys(edit);
  const start = edit.after ? old.keys.indexOf(edit.after) + 1 : 0;
  if (
    removed.length &&
    ((edit.after && !start) || removed.some((k, i) => old.keys[start + i] !== k))
  )
    return conflict();
  if (current.edits.slice(index + 1).some((e) => e.styles?.some(([id]) => id === edit.id)))
    return conflict();
  const inserted = Array.from(edit.text);
  const pos = inserted.length
    ? current.keys.indexOf(edit.id + ':0')
    : edit.after
      ? current.keys.indexOf(edit.after) + 1
      : 0;
  if (pos < 0 || inserted.some((_, i) => current.keys[pos + i] !== edit.id + ':' + i))
    return conflict();
  if (removed.length) {
    const ids = new Set(removed);
    for (const later of current.edits.slice(index + 1))
      if (deletedKeys(later).some((k) => ids.has(k))) return conflict();
    if (
      !inserted.length &&
      ((edit.after && !pos) || current.keys[pos] !== old.keys[start + removed.length])
    )
      return conflict();
  }
  const text = Array.from(old.text)
    .slice(start, start + removed.length)
    .join('');
  const undo: Edit = styleInsert(
    {
      ...emptyEdit(current, author),
      after: current.keys[pos - 1] ?? '',
      text,
      remove: inserted.length ? [[edit.id, 0, inserted.length]] : [],
    },
    removed.map((key) => old.styles.get(key) ?? 0),
  );
  const result = combine(current.edits, [undo]).text;
  const expected = Array.from(current.text);
  expected.splice(pos, inserted.length, text);
  if (result !== expected.join('') || result === current.text) return conflict();
  return { undo, result };
}
