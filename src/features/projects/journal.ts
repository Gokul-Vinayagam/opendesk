import type { StoredFile } from '../../lib/storage';
export type Kind = 'writer' | 'sheets' | 'slides';
export type Project = { id: string; name: string };
export const prefix = 'project-draft-v2:';
interface Entry {
  kind: Kind;
  doc: Project;
  time: number;
  base?: string;
}
export function parseEntry(raw: string) {
  const entry = JSON.parse(raw) as Entry;
  if (
    !entry?.doc?.id ||
    typeof entry.doc.name !== 'string' ||
    !['writer', 'sheets', 'slides'].includes(entry.kind) ||
    !Number.isFinite(entry.time)
  )
    throw Error('Invalid local draft.');
  return entry;
}
export const stamp = (file: StoredFile) => file.revision ?? String(file.updatedAt);
export function journal(kind: Kind, id: string) {
  const legacy = kind + '-draft-' + id,
    key = prefix + crypto.randomUUID();
  let prior: { key: string; raw: string } | undefined;
  return {
    read<T extends Project>(file: StoredFile, parse: (text: string) => T) {
      try {
        const previous = sessionStorage.getItem(legacy) ?? '';
        const candidate = previous.startsWith(prefix) ? localStorage.getItem(previous) : null;
        const raw = candidate ?? localStorage.getItem(legacy);
        if (!raw) return;
        const entry = JSON.parse(raw) as Entry;
        if (
          entry.doc.id !== id ||
          entry.time < file.updatedAt ||
          (candidate && (entry.kind !== kind || entry.base !== stamp(file)))
        )
          return;
        const doc = parse(JSON.stringify(entry.doc));
        prior = { key: candidate ? previous : legacy, raw };
        return doc;
      } catch {
        return;
      }
    },
    write(doc: Project, file: StoredFile) {
      try {
        localStorage.setItem(
          key,
          JSON.stringify({ kind, doc, time: Date.now(), base: stamp(file) }),
        );
        sessionStorage.setItem(legacy, key);
      } catch {
        /* IndexedDB saves and the unload guard remain active. */
      }
    },
    clear() {
      try {
        localStorage.removeItem(key);
        if (prior && localStorage.getItem(prior.key) === prior.raw)
          localStorage.removeItem(prior.key);
        if ([key, prior?.key].includes(sessionStorage.getItem(legacy) ?? ''))
          sessionStorage.removeItem(legacy);
        prior = undefined;
      } catch {
        /* Do not change successful save status. */
      }
    },
  };
}
