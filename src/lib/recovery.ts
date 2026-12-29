import type { IDBPTransaction } from 'idb';
import {
  database,
  metaKey,
  info,
  decode,
  type DeskDB,
  type StoredRecord,
  type FileInfo,
} from './database';
type Tx = IDBPTransaction<DeskDB, ('files' | 'settings' | 'versions')[], 'readwrite'>;
export interface Snapshot extends FileInfo {
  key: string;
  at: number;
  bin: boolean;
}
const prefix = 'recovery-v1:';
const base = (id: string) => prefix + encodeURIComponent(id) + ':';
const range = (key: string) => IDBKeyRange.bound(key, key + '\uffff');
async function entries(tx: Tx, id: string) {
  return (await tx.objectStore('settings').getAll(range(base(id)))).map(
    (v) => JSON.parse(v) as Snapshot,
  );
}
async function drop(tx: Tx, key: string) {
  await Promise.all([
    tx.objectStore('versions').delete(key),
    tx.objectStore('settings').delete(key),
  ]);
}
export async function purgeHistory(tx: Tx, id: string) {
  for (const s of await entries(tx, id)) await drop(tx, s.key);
}
async function retain(tx: Tx, old: StoredRecord, bin: boolean) {
  const key = base(old.id) + crypto.randomUUID();
  const item = { ...info(old), key, bin, at: Date.now() };
  await tx.objectStore('versions').put({ ...old, id: key });
  await tx.objectStore('settings').put(JSON.stringify(item), key);
  return item;
}
export async function checkpoint(tx: Tx, id: string, force = false) {
  if (force) {
    const old = await tx.objectStore('files').get(id);
    if (!old) throw Error('The previous version was removed.');
    const items = (await entries(tx, id)).filter((v) => !v.bin).sort((a, b) => b.at - a.at);
    await retain(tx, old, false);
    for (const item of items.slice(2)) await drop(tx, item.key);
    return;
  }
  const raw = await tx.objectStore('settings').get(metaKey(id));
  if (!raw) return;
  const prev = JSON.parse(raw) as FileInfo;
  if (prev.size > 8 * 1024 * 1024 || !prev.size) return;
  const items = (await entries(tx, id)).filter((v) => !v.bin).sort((a, b) => b.at - a.at);
  if (items.length && Date.now() - items[0].at < 60000) return;
  const old = await tx.objectStore('files').get(id);
  if (old) {
    await retain(tx, old, false);
    for (const item of items.slice(2)) await drop(tx, item.key);
  }
}
const begin = async () =>
  (await database()).transaction(['files', 'settings', 'versions'], 'readwrite');
export async function trash(id: string) {
  const tx = await begin();
  const old = await tx.objectStore('files').get(id);
  if (!old) return;
  const item = await retain(tx, old, true);
  await tx.objectStore('files').delete(id);
  await tx.objectStore('settings').delete(metaKey(id));
  await tx.done;
  return item;
}
export async function snapshots() {
  return (await (await database()).getAll('settings', range(prefix)))
    .map((v) => JSON.parse(v) as Snapshot)
    .sort((a, b) => b.at - a.at);
}
async function lookup(tx: Tx, key: string) {
  if (!key.startsWith(prefix)) throw Error('Invalid recovery key.');
  const raw = await tx.objectStore('settings').get(key);
  const stored = await tx.objectStore('versions').get(key);
  if (!raw || !stored) throw Error('This version is no longer available.');
  const item = JSON.parse(raw) as Snapshot;
  return { item, file: { ...stored, id: item.id } };
}
export async function retrieve(key: string) {
  return decode((await lookup(await begin(), key)).file);
}
export async function restore(key: string) {
  const tx = await begin();
  const { item, file } = await lookup(tx, key);
  const current = await tx.objectStore('files').get(item.id);
  if (item.bin && current)
    throw Error('This file is open elsewhere. Download this version instead.');
  if (!item.bin && !current) throw Error('Restore the deleted file first.');
  if (current) await retain(tx, current, false);
  await drop(tx, key);
  file.updatedAt = Date.now();
  file.revision = crypto.randomUUID();
  await tx.objectStore('files').put(file);
  await tx.objectStore('settings').put(JSON.stringify(info(file)), metaKey(file.id));
  await tx.done;
}
export async function forget(key: string) {
  const tx = await begin();
  const { item } = await lookup(tx, key);
  if (item.bin && !(await tx.objectStore('files').get(item.id))) {
    await purgeHistory(tx, item.id);
    await tx.objectStore('versions').delete(item.id);
  } else await drop(tx, key);
  await tx.done;
}
