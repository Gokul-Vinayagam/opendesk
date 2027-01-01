import { getFile, type StoredFile } from '../../lib/storage';
import { packFiles, restoreLibrary, unpackLibrary } from '../../lib/backup';
import { protectBackup, openBackup } from '../../lib/protectedBackup';
import type { Native } from './combine';
import { projectLimit } from './projectDelta';
import { links, remapLinks } from './projectLinks';

const limit = 64 * 1024 * 1024;
function check(files: StoredFile[]) {
  if (files.length > 101 || files.reduce((sum, f) => sum + f.blob.size, 0) > limit)
    throw Error('Select up to 100 linked files and 64 MiB total.');
  if (files[0].size > projectLimit) throw Error('The project exceeds 24 MiB.');
}
export async function preparePackage(doc: Native, file: StoredFile) {
  const refs = links(doc);
  const files = [file];
  check(files);
  if (refs.length > 100) throw Error('Packages support up to 100 linked files.');
  for (const ref of refs) {
    const linked = await getFile(ref.id);
    if (!linked || ref.id === file.id || linked.name !== ref.name)
      throw Error('A linked file is missing or renamed. Check the attachments.');
    files.push(linked);
    check(files);
  }
  return {
    files,
    create: async (secret: string) => {
      const archive = await packFiles(files);
      return protectBackup(archive, secret, 'ODP1');
    },
  };
}
export async function inspectPackage<T extends Native>(
  blob: Blob,
  secret: string,
  format: StoredFile,
  read: (s: string) => T,
) {
  if (blob.size > limit + 2000056) throw Error('This package exceeds 64 MiB.');
  const archive = await openBackup(blob, secret, 'ODP1');
  const files = await unpackLibrary(archive);
  check(files);
  const [project, ...assets] = files;
  if (project.type !== format.type || files.groups || files.profile)
    throw Error('Use the matching native editor for this package.');
  const source = read(await project.blob.text());
  const refs = links(source);
  const byId = new Map(assets.map((f) => [f.id, f]));
  if (refs.length !== assets.length || refs.some((ref) => byId.get(ref.id)?.name !== ref.name))
    throw Error('The attachment list does not match the package.');
  return {
    files,
    save: async () => {
      const ids = new Map(assets.map((asset) => [asset.id, crypto.randomUUID()]));
      const doc = read(JSON.stringify({ ...remapLinks(source, ids), id: crypto.randomUUID() }));
      const data = new Blob([JSON.stringify(doc)], { type: format.type });
      const now = Date.now();
      const fresh = {
        ...project,
        id: doc.id,
        revision: crypto.randomUUID(),
        updatedAt: now,
        starred: false,
        blob: data,
        size: data.size,
        name: doc.name + format.name.slice(format.name.lastIndexOf('.')),
      };
      const saved = [
        fresh,
        ...assets.map((a) => ({
          ...a,
          id: ids.get(a.id)!,
          revision: crypto.randomUUID(),
          updatedAt: now,
          starred: false,
        })),
      ];
      check(saved);
      await restoreLibrary(saved);
      return fresh;
    },
  };
}
