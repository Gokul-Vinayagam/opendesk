import { getFile, type StoredFile } from '../../lib/storage';
import { snapshots } from '../../lib/recovery';
import { projectType } from '../ocr/types';
export const restorable = (file: StoredFile) =>
  file.type !== projectType && !file.id.startsWith('ocr-asset.');
async function sameBytes(a: Blob, b: Blob, signal: AbortSignal) {
  if (a.size !== b.size) return false;
  const size = 1024 * 1024;
  for (let i = 0; i < a.size; i += size) {
    signal.throwIfAborted();
    const x = new Uint8Array(await a.slice(i, i + size).arrayBuffer()),
      y = new Uint8Array(await b.slice(i, i + size).arrayBuffer());
    if (!x.every((n, j) => n === y[j])) return false;
  }
  return true;
}
export type Comparison = {
  file: StoredFile;
  status: 'Missing' | 'In trash' | 'Same content' | 'Different content';
  localName?: string;
};
export async function compareArchive(
  files: StoredFile[],
  signal: AbortSignal,
  progress: (n: number) => void,
) {
  const bin = new Set((await snapshots()).filter((s) => s.bin).map((s) => s.id));
  const rows: Comparison[] = [];
  for (const file of files) {
    signal.throwIfAborted();
    if (file.id.startsWith('ocr-asset.')) continue;
    const local = await getFile(file.id);
    const status = local
      ? (await sameBytes(file.blob, local.blob, signal))
        ? 'Same content'
        : 'Different content'
      : bin.has(file.id)
        ? 'In trash'
        : 'Missing';
    signal.throwIfAborted();
    rows.push({ file, status, localName: local?.name });
    progress(rows.length);
  }
  return rows;
}
export async function restoreMissing(rows: Comparison[], selected: Set<string>) {
  const { restoreLibrary } = await import('../../lib/backup');
  return restoreLibrary(
    rows
      .filter((r) => r.status === 'Missing' && selected.has(r.file.id) && restorable(r.file))
      .map((r) => r.file),
  );
}
