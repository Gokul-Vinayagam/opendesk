export type Revision = { id: string; parent: string; body: string; author: string };
export function mergeNotes(...sets: Revision[][]) {
  const entries = new Map<string, Revision>();
  let total = 0;
  for (const data of sets) {
    if (!Array.isArray(data)) throw Error('Invalid note data.');
    for (const r of data) {
      if (
        !r ||
        typeof r.body !== 'string' ||
        typeof r.author !== 'string' ||
        typeof r.id !== 'string' ||
        typeof r.parent !== 'string' ||
        !/^[a-f0-9-]{36}$/.test(r.id) ||
        (r.parent !== '' && !entries.has(r.parent)) ||
        r.author.length > 40 ||
        r.body.length > 4000
      )
        throw Error('Invalid note data.');
      const previous = entries.get(r.id);
      if (previous) {
        if (
          previous.parent !== r.parent ||
          previous.body !== r.body ||
          previous.author !== r.author
        )
          throw Error('Conflicting revision IDs.');
        continue;
      }
      total += r.body.length;
      if (total > 100000 || entries.size >= 250)
        throw Error('Room full. Save a copy and open a new room.');
      entries.set(r.id, { id: r.id, parent: r.parent, author: r.author, body: r.body });
    }
  }
  return [...entries.values()];
}
export function latestNotes(data: Revision[]) {
  const replaced = new Set(data.map((r) => r.parent));
  return data.filter((r) => !replaced.has(r.id) && r.body);
}
