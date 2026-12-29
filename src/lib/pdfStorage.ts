import {
  database,
  encode,
  decode,
  type FileInfo,
  type StoredFile,
  info,
  metaKey,
  ChangedProject,
} from './database';
export async function overwriteFile(file: StoredFile, expected?: FileInfo): Promise<void> {
  const record = await encode(file);
  const transaction = (await database()).transaction(
    ['files', 'versions', 'settings'],
    'readwrite',
  );
  const old = await transaction.objectStore('files').get(file.id);
  if (!old) throw new Error('The original file is no longer in this workspace.');
  if (expected) {
    checkPdf(old, expected);
    record.revision = file.revision = crypto.randomUUID();
    record.starred = file.starred = old.starred;
  }
  await transaction.objectStore('versions').put(old);
  await transaction.objectStore('settings').put(JSON.stringify(info(file)), metaKey(file.id));
  await transaction.objectStore('files').put(record);
  await transaction.done;
}

function checkPdf(current: FileInfo | undefined, expected: FileInfo) {
  if (
    !current ||
    current.id !== expected.id ||
    current.revision !== expected.revision ||
    current.updatedAt !== expected.updatedAt
  )
    throw new ChangedProject('This PDF changed elsewhere. Use Save as copy to keep your edits.');
}
export async function undoOverwrite(
  id: string,
  expected?: FileInfo,
): Promise<StoredFile | undefined> {
  const transaction = (await database()).transaction(
    ['files', 'versions', 'settings'],
    'readwrite',
  );
  const prior = await transaction.objectStore('versions').get(id);
  if (expected) {
    const current = await transaction.objectStore('files').get(id);
    checkPdf(current, expected);
    if (prior) {
      prior.revision = crypto.randomUUID();
      prior.starred = current!.starred;
    }
  }
  if (prior) {
    await transaction.objectStore('versions').delete(id);
    await transaction.objectStore('settings').put(JSON.stringify(info(prior)), metaKey(id));
    await transaction.objectStore('files').put(prior);
  }
  await transaction.done;
  return prior ? decode(prior) : undefined;
}

export async function hasUndoVersion(id: string): Promise<boolean> {
  return Boolean(await (await database()).get('versions', id));
}
