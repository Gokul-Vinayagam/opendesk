import { openDB, type DBSchema } from 'idb';
import type { Binding } from './deviceUpdate';
export type Remembered = Binding & { linkId?: string };
interface Links extends DBSchema {
  device: { key: string; value: Remembered };
}
async function store() {
  return openDB<Links>('opendesk-local-links', 1, {
    upgrade(db) {
      db.createObjectStore('device');
    },
  });
}
export async function readLink(id: string) {
  const db = await store();
  try {
    return await db.get('device', id);
  } finally {
    db.close();
  }
}
export async function saveLink(id: string, binding?: Binding) {
  const db = await store();
  try {
    if (!binding) {
      await db.delete('device', id);
      return;
    }
    if (id !== binding.id) throw Error('Select the matching workspace file.');
    const saved = { ...binding, linkId: crypto.randomUUID() };
    await db.put('device', saved, id);
    return saved;
  } finally {
    db.close();
  }
}
// Only advance the same remembered handle after a verified change. A different
// tab may have forgotten the link, saved another one or moved its checkpoint.
export async function refreshLink(saved: Remembered, binding: Binding) {
  if (!saved.linkId || binding.id !== saved.id || binding.handle !== saved.handle) return;
  const db = await store();
  try {
    const tx = db.transaction('device', 'readwrite');
    const stored = await tx.store.get(saved.id);
    if (
      stored?.linkId !== saved.linkId ||
      (stored.base !== saved.base && stored.base !== binding.base)
    ) {
      await tx.done;
      return;
    }
    const next = { ...saved, base: binding.base };
    await tx.store.put({ ...stored, base: binding.base }, saved.id);
    await tx.done;
    return next;
  } finally {
    db.close();
  }
}
