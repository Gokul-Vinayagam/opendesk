import { openDB, type DBSchema } from 'idb';

export interface StoredFile {
  revision?: string;
  id: string;
  name: string;
  type: string;
  size: number;
  updatedAt: number;
  starred: boolean;
  blob: Blob;
}

export type FileInfo = Omit<StoredFile, 'blob'>;
export const metaKey = (id: string) => 'file-index-v1:' + id;
export function info({ id, name, type, size, updatedAt, starred, revision }: FileInfo): FileInfo {
  return { id, name, type, size, updatedAt, starred, ...(revision ? { revision } : {}) };
}
export type StoredRecord = Omit<StoredFile, 'blob'> & { blob?: Blob; data?: ArrayBuffer };
export const encode = async ({ blob, ...file }: StoredFile): Promise<StoredRecord> => ({
  ...file,
  data: await blob.arrayBuffer(),
});
export const decode = ({ data, blob, ...file }: StoredRecord): StoredFile => ({
  ...file,
  blob: blob ?? new Blob(data ? [data] : [], { type: file.type }),
});

export interface DeskDB extends DBSchema {
  files: { key: string; value: StoredRecord; indexes: { 'by-updated': number } };
  settings: { key: string; value: string };
  versions: { key: string; value: StoredRecord };
}

let connection: ReturnType<typeof openDB<DeskDB>> | undefined;
export function database() {
  if (connection) return connection;
  const pending = openDB<DeskDB>('opendesk', 2, {
    blocking(_old, _next, event) {
      (event.target as IDBDatabase).close();
      if (connection === pending) connection = undefined;
    },
    terminated() {
      if (connection === pending) connection = undefined;
    },
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        db.createObjectStore('files', { keyPath: 'id' }).createIndex('by-updated', 'updatedAt');
        db.createObjectStore('settings');
      }
      if (oldVersion < 2) db.createObjectStore('versions', { keyPath: 'id' });
    },
  });

  connection = pending;
  void pending.catch(() => {
    if (connection === pending) connection = undefined;
  });
  return pending;
}
export class ChangedProject extends Error {}
