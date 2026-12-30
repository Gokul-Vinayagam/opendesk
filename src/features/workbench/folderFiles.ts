import { supported } from './intake';
export type Folder = FileSystemDirectoryHandle & {
  values: () => AsyncIterableIterator<FileSystemFileHandle | FileSystemDirectoryHandle>;
};
export async function folderFiles(folder: Folder) {
  const items: File[] = [];
  for await (const item of folder.values()) {
    if (item.kind === 'file' && supported.test(item.name)) items.push(await item.getFile());
    if (items.length >= 500)
      throw Error('Choose a folder containing fewer than 500 supported files.');
  }
  return items.sort((a, b) => b.lastModified - a.lastModified);
}
type Entry = Pick<File, 'name' | 'size' | 'lastModified'>;
export function changedNames(previous: Entry[], next: Entry[]) {
  const byName = new Map(previous.map((f) => [f.name, f]));
  const changed = new Set<string>();
  for (const f of next) {
    const old = byName.get(f.name);
    if (!old || f.lastModified !== old.lastModified || f.size !== old.size) changed.add(f.name);
    byName.delete(f.name);
  }
  return [...changed, ...byName.keys()];
}
