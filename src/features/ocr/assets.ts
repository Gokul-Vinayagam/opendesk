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
