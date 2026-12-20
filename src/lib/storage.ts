import { openDB, type DBSchema } from 'idb';

export interface StoredFile {
  id: string;
  name: string;
  type: string;
  size: number;
  updatedAt: number;
  starred: boolean;
  blob: Blob;
}

type StoredRecord = Omit<StoredFile, 'blob'> & { blob?: Blob; data?: ArrayBuffer };
const encode = async ({ blob, ...file }: StoredFile): Promise<StoredRecord> => ({
  ...file,
  data: await blob.arrayBuffer(),
});
const decode = ({ data, blob, ...file }: StoredRecord): StoredFile => ({
  ...file,
  blob: blob ?? new Blob(data ? [data] : [], { type: file.type }),
});

interface DeskDB extends DBSchema {
  files: { key: string; value: StoredRecord; indexes: { 'by-updated': number } };
  settings: { key: string; value: string };
  versions: { key: string; value: StoredRecord };
}

const database = () =>
  openDB<DeskDB>('opendesk', 2, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        db.createObjectStore('files', { keyPath: 'id' }).createIndex('by-updated', 'updatedAt');
        db.createObjectStore('settings');
      }
      if (oldVersion < 2) db.createObjectStore('versions', { keyPath: 'id' });
    },
  });

export async function listFiles(): Promise<StoredFile[]> {
  return (await (await database()).getAll('files'))
    .map(decode)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getFile(id: string): Promise<StoredFile | undefined> {
  const file = await (await database()).get('files', id);
  return file ? decode(file) : undefined;
}

export async function putFile(file: StoredFile): Promise<void> {
  const record = await encode(file);
  await (await database()).put('files', record);
  void requestPersistence().catch(() => {
    /* Persistence is optional and must never block a completed save. */
  });
}

async function requestPersistence(): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
    const db = await database();
    if (!(await db.get('settings', 'persistence-requested'))) {
      await db.put('settings', 'true', 'persistence-requested');
      try {
        await navigator.storage.persist();
      } catch {
        /* Storage remains usable without persistence. */
      }
    }
  }
}

export async function removeFile(id: string): Promise<void> {
  const transaction = (await database()).transaction(['files', 'versions'], 'readwrite');
  await Promise.all([
    transaction.objectStore('files').delete(id),
    transaction.objectStore('versions').delete(id),
  ]);
  await transaction.done;
}

export async function overwriteFile(file: StoredFile): Promise<void> {
  const record = await encode(file);
  const transaction = (await database()).transaction(['files', 'versions'], 'readwrite');
  const old = await transaction.objectStore('files').get(file.id);
  if (!old) throw new Error('The original file is no longer in this workspace.');
  await transaction.objectStore('versions').put(old);
  await transaction.objectStore('files').put(record);
  await transaction.done;
}

export async function undoOverwrite(id: string): Promise<StoredFile | undefined> {
  const transaction = (await database()).transaction(['files', 'versions'], 'readwrite');
  const prior = await transaction.objectStore('versions').get(id);
  if (prior) {
    await transaction.objectStore('versions').delete(id);
    await transaction.objectStore('files').put(prior);
  }
  await transaction.done;
  return prior ? decode(prior) : undefined;
}

export async function hasUndoVersion(id: string): Promise<boolean> {
  return Boolean(await (await database()).get('versions', id));
}

export async function getSetting(key: string): Promise<string | undefined> {
  return (await database()).get('settings', key);
}

export async function putSetting(key: string, value: string): Promise<void> {
  await (await database()).put('settings', value, key);
}

// A single readwrite transaction serializes competing updates across tabs.
export async function updateSetting(
  key: string,
  revise: (current: string | undefined) => string,
): Promise<string> {
  const tx = (await database()).transaction('settings', 'readwrite');
  const next = revise(await tx.store.get(key));
  await Promise.all([tx.store.put(next, key), tx.done]);
  return next;
}

export function createTextFile(name = 'Untitled document.txt'): StoredFile {
  const blob = new Blob([''], { type: 'text/plain' });
  return {
    id: crypto.randomUUID(),
    name,
    type: 'text/plain',
    size: blob.size,
    updatedAt: Date.now(),
    starred: false,
    blob,
  };
}

export async function importFiles(files: FileList | File[]): Promise<StoredFile[]> {
  const stored = Array.from(files).map((file) => ({
    id: crypto.randomUUID(),
    name: file.name,
    type: file.type || 'application/octet-stream',
    size: file.size,
    updatedAt: Date.now(),
    starred: false,
    blob: file as Blob,
  }));
  await Promise.all(stored.map(putFile));
  return stored;
}

export function downloadFile(file: StoredFile): void {
  const url = URL.createObjectURL(file.blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = file.name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
