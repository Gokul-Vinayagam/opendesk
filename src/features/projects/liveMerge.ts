import { projectLimit } from './projectDelta';
import { reconcile, type Native } from './combine';
import type { StoredFile } from '../../lib/storage';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// The automatic path is narrower than the interactive three-way comparison.
// Never silently choose a name, mix edits across changed grid layouts or remap rows.
export function combineLive<T extends Native>(
  base: Native,
  mine: Native,
  remote: Native,
  read: (text: string) => T,
) {
  if ([mine, remote].some((d) => d.id !== base.id || d.name !== base.name)) return;
  if ('sheets' in base && 'sheets' in mine && 'sheets' in remote) {
    const layout = (d: typeof base) => ({
      ...d,
      sheets: d.sheets.map((sheet) => ({ ...sheet, cells: undefined })),
    });
    if (!same(layout(base), layout(mine)) || !same(layout(base), layout(remote))) return;
  }
  if ('body' in base && 'body' in mine && 'body' in remote) {
    // An insertion or reorder must not attach an edit to a different block.
    const a = base.body.content ?? [];
    const concurrent =
      !same(mine.body, remote.body) && !same(base.body, mine.body) && !same(base.body, remote.body);
    for (const d of [mine, remote]) {
      const b = d.body.content ?? [];
      if (concurrent) {
        if (a.length !== b.length || a.some((n, i) => n.type !== b[i].type)) return;
        const known = new Set(a.map((n) => JSON.stringify(n)));
        if (b.some((n, i) => !same(n, a[i]) && known.has(JSON.stringify(n)))) return;
      }
    }
  }
  const { doc, conflicts } = reconcile(base, mine, remote);
  if (conflicts) return;
  const text = JSON.stringify({ ...doc, id: base.id, name: base.name });
  if (new Blob([text]).size > projectLimit) return;
  return read(text);
}

export async function incoming<T extends Native>(
  old: StoredFile,
  file: StoredFile | undefined,
  read: (text: string) => T,
) {
  if (!file || old.id !== file.id || file.type !== old.type || !file.revision)
    throw Error('File removed or replaced. Reopen the project to check it.');
  if (file.size > projectLimit || old.size > projectLimit)
    throw Error('Live tabs supports files up to 24 MiB.');
  const value = read(await file.blob.text());
  if (value.id !== old.id) throw Error('Project ID changed. Reopen the project to check it.');
  return value;
}
