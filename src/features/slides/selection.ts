import type { Changes } from './preserve';
import type { scan } from './scan';
type Preview = Awaited<ReturnType<typeof scan>>;
export function selectChanges(result: Preview, excluded: Set<number>): Changes {
  const next = new Map(result.next);
  const touched = new Set<number>();

  for (const i of excluded) {
    const { section, index } = result.hits[i];
    const rows = touched.has(section)
      ? (next.get(section) ?? new Map<number, string>())
      : new Map(next.get(section));
    touched.add(section);
    for (const key of result.hits[i].indices ?? [index]) {
      const old = result.original.get(section)?.get(key);
      if (old === undefined) rows.delete(key);
      else rows.set(key, old);
    }
    if (rows.size) next.set(section, rows);
    else next.delete(section);
  }
  return next;
}
