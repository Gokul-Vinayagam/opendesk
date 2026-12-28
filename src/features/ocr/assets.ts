import { openDB } from 'idb';
const db = () =>
  openDB('opendesk-ocr-assets', 1, {
    upgrade(database) {
      database.createObjectStore('assets');
    },
  });
export async function saveAsset(blob: Blob): Promise<string> {
  const id = crypto.randomUUID();
  await (await db()).put('assets', { data: await blob.arrayBuffer(), type: blob.type }, id);
  return id;
}
export async function getAsset(id: string): Promise<Blob> {
  const entry: { data: ArrayBuffer; type: string } | undefined = await (
    await db()
  ).get('assets', id);
  if (!entry)
    throw new Error('A source image is missing from local storage. Import the source again.');
  return new Blob([entry.data], { type: entry.type });
}
export async function deleteAsset(id: string): Promise<void> {
  await (await db()).delete('assets', id);
}
export async function restoreAsset(id: string, blob: Blob) {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw Error('Invalid OCR asset ID.');
  const data = await blob.arrayBuffer();
  const tx = (await db()).transaction('assets', 'readwrite');
  const old = await tx.store.get(id);
  if (old) {
    const bytes = new Uint8Array(data);
    if (
      old.data.byteLength !== data.byteLength ||
      new Uint8Array(old.data).some((v, i) => bytes[i] !== v)
    )
      throw Error('Conflicting OCR asset. Restore in a separate workspace.');
    return false;
  }
  await tx.store.add({ data, type: blob.type }, id);
  await tx.done;
  return true;
}
