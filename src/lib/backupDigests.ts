import type { StoredFile } from './database';
export const digest = async (blob: Blob) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('');
// Group small entries to avoid a sequential round trip per file. Read large files alone.
export async function digests(files: StoredFile[]) {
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
