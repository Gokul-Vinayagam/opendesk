import type { Group } from '../features/collections/library';
export const groupKey = 'collections-v1';
export function collections(raw: string | undefined, allowed?: Set<string>): Group[] {
  const items = JSON.parse(raw ?? '[]') as Group[];
  if (!Array.isArray(items) || items.length > 1000)
    throw Error('Choose a library with at most 1,000 collections.');
  return items.map((g) => {
    if (
      !g ||
      typeof g.name !== 'string' ||
      !g.name.trim() ||
      g.name.length > 64 ||
      typeof g.id !== 'string' ||
      !/^[-\w.]{1,200}$/.test(g.id) ||
      !Array.isArray(g.ids) ||
      !g.ids.every((id) => typeof id === 'string')
    )
      throw Error('Invalid collection metadata.');
    return {
      id: g.id,
      name: g.name.trim(),
      ids: [...new Set(g.ids.filter((id) => !allowed || allowed.has(id)))],
    };
  });
}
export function restoreGroups(raw: string | undefined, incoming: Group[], active: Set<string>) {
  const result = collections(raw);
  const names = new Set(result.map((g) => g.name.toLowerCase())),
    ids = new Set(result.map((g) => g.id));
  for (const g of incoming) {
    if (ids.has(g.id) || names.has(g.name.toLowerCase())) continue;
    if (result.length >= 1000) throw Error('Too many collections to restore.');
    result.push({ ...g, ids: g.ids.filter((id) => active.has(id)) });
    names.add(g.name.toLowerCase());
    ids.add(g.id);
  }
  return JSON.stringify(result);
}
