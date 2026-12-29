import { collections, restoreGroups, groupKey } from './collectionBackup';
import { getSetting } from './storage';
import type { Profile } from './profileBackup';
type Archive = StoredFile[] & { profile?: Profile; groups?: ReturnType<typeof collections> };
import { getAsset, restoreAsset } from '../features/ocr/assets';
import { projectType, type OcrProject } from '../features/ocr/types';
const assetPrefix = 'ocr-asset.';
import {
  database,
  info,
  decode,
  encode,
  metaKey,
  type FileInfo,
  type StoredFile,
} from './database';
const limit = 128 * 1024 * 1024;
const invalid = () => Error('Invalid or damaged OpenDesk backup. Keep your original files.');
const digest = async (blob: Blob) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('');
// Group small entries to avoid a sequential round trip per file. Read large files alone.
async function digests(files: StoredFile[]) {
  const hashes: string[] = [];
  for (let i = 0; i < files.length;) {
    let bytes = 0,
      end = i;
    while (
      end < files.length &&
      end - i < 6 &&
      (end === i || bytes + files[end].blob.size <= 4 * 1024 * 1024)
    ) {
      bytes += files[end++].blob.size;
    }
    hashes.push(...(await Promise.all(files.slice(i, end).map((f) => digest(f.blob)))));
    i = end;
  }
  return hashes;
}
export async function exportLibrary(
  includeProfile: boolean | Profile = false,
  selection?: readonly string[],
  includeTranslations = false,
) {
  const tx = (await database()).transaction('files', 'readonly');
  const files: StoredFile[] = [];
  let bytes = 0;
  if (selection) {
    const keys = new Set(selection);
    if (!keys.size || keys.size > 1000) throw Error('Select between 1 and 1,000 files.');
    const rows = await tx.store.count();
    if (!rows) throw Error('The library is empty.');
    for (const id of keys) {
      const raw = await tx.store.get(id);
      if (!raw) throw Error('A selected file is missing. Refresh the list.');
      const file = decode(raw);
      bytes += file.blob.size;
      if (bytes > limit) throw Error('Select files totaling at most 128 MiB.');
      files.push(file);
    }
  }
  let cursor = selection ? null : await tx.store.openCursor();
  while (cursor) {
    const file = decode(cursor.value);
    bytes += file.blob.size;
    if (files.length >= 1000 || bytes > limit)
      throw Error('Workspace exceeds 1,000 files or 128 MiB. Export smaller collections instead.');
    files.push(file);
    cursor = await cursor.continue();
  }
  if (!files.length) throw Error('No files to back up.');
  const assets = new Set<string>();
  for (const project of files.filter((f) => f.type === projectType)) {
    const content = JSON.parse(await project.blob.text()) as OcrProject;
    for (const page of content.pages)
      for (const id of [page.source, page.image])
        if (id && !assets.has(id)) {
          const blob = await getAsset(id);
          bytes += blob.size;
          if (files.length >= 1000 || bytes > limit)
            throw Error('Workspace including OCR assets exceeds the backup limit.');
          assets.add(id);
          files.push({
            id: assetPrefix + id,
            name: 'OCR source',
            blob,
            type: blob.type,
            updatedAt: project.updatedAt,
            size: blob.size,
            starred: false,
          });
        }
  }
  const hashes = await digests(files);
  const index = files.map((file, i) => ({
    ...info(file),
    size: file.blob.size,
    digest: hashes[i],
  }));
  const groups = collections(
    await getSetting(groupKey),
    new Set(files.filter((f) => !f.id.startsWith(assetPrefix)).map((f) => f.id)),
  ).filter((group) => !selection || group.ids.length);
  if (groups.length)
    Object.assign(index[0], {
      groups,
      groupDigest: await digest(new Blob([JSON.stringify(groups)])),
    });
  if (includeProfile) {
    const { gatherProfile, validateProfile } = await import('./profileBackup');
    const ids = new Set(files.map((f) => f.id));
    const profile =
      includeProfile === true
        ? await gatherProfile(getSetting, ids, includeTranslations)
        : validateProfile(includeProfile, ids);
    if (Object.keys(profile).length)
      Object.assign(index[0], {
        profile,
        profileDigest: await digest(new Blob([JSON.stringify(profile)])),
      });
  }
  const manifest = new TextEncoder().encode(JSON.stringify(index));
  if (manifest.length > 2000000) throw Error('File index too large.');
  const header = new Uint8Array(8);
  header.set([79, 68, 66, 49]);
  new DataView(header.buffer).setUint32(4, manifest.length);
  return new Blob([header, manifest, ...files.map((f) => f.blob)], {
    type: 'application/octet-stream',
  });
}
export async function unpackLibrary(archive: Blob) {
  if (archive.size > limit + 2000008 || archive.size < 10) throw invalid();
  const header = new DataView(await archive.slice(0, 8).arrayBuffer());
  const size = header.getUint32(4);
  if (header.getUint32(0) !== 0x4f444231 || size > 2000000) throw invalid();
  const index = JSON.parse(await archive.slice(8, 8 + size).text()) as (FileInfo & {
    digest: string;
    groups?: unknown;
    groupDigest?: string;
    profile?: unknown;
    profileDigest?: string;
  })[];
  if (!Array.isArray(index) || index.length > 1000 || !index.length) throw invalid();
  let cursor = size + 8;
  const ids = new Set<string>(),
    files: Archive = [];
  for (const entry of index) {
    if (
      !entry ||
      typeof entry.id !== 'string' ||
      !/^[-\w.]{1,200}$/.test(entry.id) ||
      ids.has(entry.id) ||
      typeof entry.name !== 'string' ||
      !entry.name ||
      entry.name.length > 1024 ||
      typeof entry.type !== 'string' ||
      entry.type.length > 256 ||
      (entry.revision !== undefined &&
        (typeof entry.revision !== 'string' || entry.revision.length > 128)) ||
      !Number.isSafeInteger(entry.size) ||
      entry.size < 0 ||
      !Number.isFinite(entry.updatedAt) ||
      Math.abs(entry.updatedAt) > 8640000000000000 ||
      typeof entry.starred !== 'boolean'
    )
      throw invalid();
    ids.add(entry.id);
    const blob = archive.slice(cursor, cursor + entry.size, entry.type);
    if (blob.size !== entry.size) throw invalid();
    cursor += entry.size;
    files.push({ ...info(entry), blob });
  }
  if (cursor !== archive.size) throw invalid();
  if ((await digests(files)).some((hash, i) => hash !== index[i].digest)) throw invalid();
  if (index[0].groups !== undefined) {
    const raw = JSON.stringify(index[0].groups);
    if ((await digest(new Blob([raw]))) !== index[0].groupDigest) throw invalid();
    files.groups = collections(
      raw,
      new Set(files.filter((f) => !f.id.startsWith(assetPrefix)).map((f) => f.id)),
    );
  }
  if (index[0].profile !== undefined) {
    const { validateProfile } = await import('./profileBackup');
    if ((await digest(new Blob([JSON.stringify(index[0].profile)]))) !== index[0].profileDigest)
      throw invalid();
    files.profile = validateProfile(index[0].profile, ids);
  }
  return files;
}
export async function restoreLibrary(files: Archive, includeProfile = false, mergeNamed = false) {
  const helper = includeProfile && files.profile ? await import('./profileBackup') : undefined;
  const records = await Promise.all(files.filter((f) => !f.id.startsWith(assetPrefix)).map(encode));
  let assets = 0;
  for (const file of files.filter((f) => f.id.startsWith(assetPrefix))) {
    if (await restoreAsset(file.id.slice(assetPrefix.length), file.blob)) assets++;
  }
  const tx = (await database()).transaction(['files', 'settings'], 'readwrite');
  let added = assets;
  try {
    const current = new Set(await tx.objectStore('files').getAllKeys());
    const active = new Set(current);
    const deleted = await tx
      .objectStore('settings')
      .getAll(IDBKeyRange.bound('recovery-v1:', 'recovery-v1:\uffff'));
    for (const row of deleted) {
      const item = JSON.parse(row);
      if (item.bin) current.add(item.id);
    }
    for (const record of records) {
      if (current.has(record.id)) continue;
      await tx.objectStore('files').add(record);
      await tx.objectStore('settings').put(JSON.stringify(info(record)), metaKey(record.id));
      active.add(record.id);
      added++;
    }
    if (files.groups?.length) {
      const settings = tx.objectStore('settings');
      await settings.put(
        restoreGroups(await settings.get(groupKey), files.groups, active),
        groupKey,
      );
    }
    if (helper && files.profile) await helper.restoreProfile(tx, files.profile, active, mergeNamed);
    await tx.done;
    return added;
  } catch (e) {
    try {
      tx.abort();
    } catch {
      /* transaction closed */
    }
    await tx.done.catch(() => {});
    throw e;
  }
}
