import { getFile } from '../../lib/storage';
import { digest } from './snapshot';
export type Binding = { handle: FileSystemFileHandle; base: string; id: string };
export function changesSince(base: string, device: string, local: string) {
  if (device === local) return 'Same content';
  if (device === base) return 'Workspace changed';
  return local === base ? 'Device changed' : 'Both copies changed';
}
export async function compare({ handle, id, base }: Binding) {
  const local = await getFile(id);
  if (!local) throw Error('Local file removed.');
  const file = await handle.getFile(),
    device = await digest(file),
    hash = await digest(local.blob);
  return { state: changesSince(base, device, hash), file, device, local, hash };
}
export async function pushUpdate(binding: Binding) {
  const { state, local, hash } = await compare(binding);
  if (state !== 'Workspace changed')
    throw Error('Device content changed or already matches. Check both versions first.');
  const writer = await binding.handle.createWritable();
  try {
    if ((await digest(await binding.handle.getFile())) !== binding.base)
      throw Error('The device file changed. Update stopped.');
    await writer.write(local.blob);
    await writer.close();
  } catch (e) {
    await writer.abort().catch(() => {});
    throw e;
  }
  if ((await digest(await binding.handle.getFile())) !== hash)
    throw Error('The write could not be verified. Check the file.');
  return hash;
}
