export const limit = 60000000;
export async function digest(blob: Blob) {
  if (blob.size > limit) throw Error('Choose a file under 60 MB.');
  const bytes = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return [...new Uint8Array(bytes)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
export async function snapshot(dir: FileSystemDirectoryHandle, name: string, blob: Blob) {
  const hash = await digest(blob),
    filename = hash + '--' + name.replace(/[\\/:*?"<>|]/g, '_').slice(-80);
  let existing: FileSystemFileHandle | undefined;
  try {
    existing = await dir.getFileHandle(filename);
  } catch (e) {
    if (!(e instanceof DOMException && e.name === 'NotFoundError')) throw e;
  }
  if (existing) {
    if ((await digest(await existing.getFile())) === hash)
      return 'Already in sync. The folder has this exact version.';
    throw Error('The matching snapshot was modified. Choose another folder to keep both versions.');
  }
  const handle = await dir.getFileHandle(filename, { create: true });
  if ((await handle.getFile()).size) throw Error('Another file appeared. Refresh the folder.');
  const writer = await handle.createWritable();
  try {
    await writer.write(blob);
    await writer.close();
  } catch (e) {
    await writer.abort().catch(() => {});
    throw e;
  }
  if (hash !== (await digest(await handle.getFile())))
    throw Error('Unable to verify the saved file.');
  return 'Saved and verified ' + name + '. Earlier versions stay in the folder.';
}
