import { lineChanges } from '../lineChanges';
type Run = { index: number; name: string; text: string };
// If a paragraph was inserted, use unchanged runs as boundaries. Never
// distribute a replacement across differently sized stretches of text.
export function alignRuns<T extends Run>(left: T[], right: T[]) {
  const key = (v: T) => JSON.stringify([v.name, v.text]);
  const changes = lineChanges(left.map(key), right.map(key));
  const matched = new Map<string, T>();
  let skipped = 0;
  for (const c of changes) {
    if (c.before.length !== c.after.length) {
      skipped++;
      continue;
    }
    for (let i = 0; i < c.before.length; i++) {
      const a = left[c.left + i],
        b = right[c.right + i];
      if (a.name === b.name) matched.set(String(a.index), b);
      else skipped++;
    }
  }
  return { matched, skipped };
}
