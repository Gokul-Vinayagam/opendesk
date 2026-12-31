import type { Replacement } from './studioTypes';
export type Selection = { seen: number; description: string };
export function selectOccurrence(
  before: string,
  change: Extract<Replacement, { kind: 'text' }>,
  selection: Selection,
) {
  const { find, text, occurrence } = change;
  const count = before.split(find).length - 1;
  const local = occurrence === undefined ? undefined : occurrence - selection.seen;
  selection.seen += count;
  if (local !== undefined && (local < 1 || local > count)) return;
  if (
    (local === undefined && !change.all && count !== 1) ||
    before.length + (local ? 1 : count) * (text.length - find.length) > 32767
  )
    throw Error('Ambiguous or oversized text replacement');
  if (local === undefined) return { after: before.split(find).join(text) };
  let at = 0;
  for (let i = 1; i < local; i++) at = before.indexOf(find, at) + find.length;
  at = before.indexOf(find, at);
  const left = before.slice(0, at),
    right = before.slice(at + find.length);
  const compact = (s: string) => (s.length > 60 ? s.slice(0, 57) + '…' : s);
  selection.description =
    left.slice(-35) +
    '【' +
    compact(find) +
    ' → ' +
    compact(text) +
    '】' +
    right.slice(0, 35) +
    ' · Match ' +
    occurrence;
  return { at, after: left + text + right };
}
