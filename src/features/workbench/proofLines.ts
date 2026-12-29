import { proof } from './language';
export function suggestions(source: string) {
  const changes: { start: number; before: string; after: string }[] = [];
  for (const match of source.matchAll(/[^\r\n]+/g)) {
    const before = match[0],
      after = proof(before);
    if (before !== after) changes.push({ start: match.index, before, after });
  }
  return changes;
}
export function applySuggestions(
  source: string,
  items: ReturnType<typeof suggestions>,
  selected: Set<number>,
) {
  let cursor = 0,
    result = '';
  for (const { start, before, after } of items) {
    if (!selected.has(start)) continue;
    result += source.slice(cursor, start) + after;
    cursor = start + before.length;
  }
  return result + source.slice(cursor);
}
