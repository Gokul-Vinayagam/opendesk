import { getFile, putFile } from '../../lib/storage';
import { checkOfficeLink, officeLink } from './officeLink';
import { digest } from './snapshot';
export type Binding = { handle: FileSystemFileHandle; base: string; id: string };
export function changesSince(base: string, device: string, local: string) {
  if (device === local) return 'Same content';
  if (device === base) return 'Workspace changed';
  return local === base ? 'Device changed' : 'Both copies changed';
}
export async function compare({ handle, id, base }: Binding, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const [local, file] = await Promise.all([getFile(id), handle.getFile()]);
  signal?.throwIfAborted();
  if (!local) throw Error('Local file removed.');
  const device = await digest(file);
  signal?.throwIfAborted();
  const hash = await digest(local.blob);
  signal?.throwIfAborted();
  return { state: changesSince(base, device, hash), file, device, local, hash };
}
export async function pushUpdate(
  binding: Binding,
  reviewed?: string,
  signal?: AbortSignal,
  profile?: File,
) {
  const { state, local, hash, file } = await compare(binding, signal);
  signal?.throwIfAborted();
  if (state !== 'Workspace changed' || (reviewed && reviewed !== hash))
    throw Error('Device content changed or already matches. Check both versions first.');
  await checkOfficeLink(local, file, signal);
  if (profile)
    await (await import('./checkSync')).checkSync(local.blob, local.name, file.name, profile);
  signal?.throwIfAborted();
  const writer = await binding.handle.createWritable();
  try {
    if ((await digest(await binding.handle.getFile())) !== binding.base)
      throw Error('The device file changed. Update stopped.');
    signal?.throwIfAborted();
    await writer.write(local.blob);
    const latest = await getFile(binding.id);
    if (
      !latest ||
      (await digest(latest.blob)) !== hash ||
      (await digest(await binding.handle.getFile())) !== binding.base
    )
      throw Error('Files changed during sync. Review both copies.');
    signal?.throwIfAborted();
    await writer.close();
  } catch (e) {
    await writer.abort().catch(() => {});
    throw e;
  }
  if ((await digest(await binding.handle.getFile())) !== hash)
    throw Error('The write could not be verified. Check the file.');
  return hash;
}

export function supportsPull(name: string) {
  return (
    officeLink.test(name) || /\.(txt|md|csv|tsv|odt|rtf|opendoc|opensheet|openslides)$/i.test(name)
  );
}
export async function pullUpdate(
  binding: Binding,
  reviewed: string,
  signal?: AbortSignal,
  profile?: File,
) {
  const { state, local, device, file } = await compare(binding, signal);
  if (state !== 'Device changed' || device !== reviewed)
    throw Error('Content changed since the check. Review both versions again.');
  if (
    !supportsPull(local.name) ||
    file.name.split('.').at(-1)?.toLowerCase() !== local.name.split('.').at(-1)?.toLowerCase()
  )
    throw Error('Use a separate copy for different file types.');
  await checkOfficeLink(local, file, signal);
  const bytes = await file.arrayBuffer();
  signal?.throwIfAborted();
  const blob = new Blob([bytes], { type: local.type });
  if (profile) await (await import('./checkSync')).checkSync(blob, local.name, file.name, profile);
  if ((await digest(blob)) !== device) throw Error('Device changed while reading.');
  const binary = /\.(rtf|odt)$/i.test(local.name);
  if (binary) {
    const { importWriter } = await import('../writer/import');
    await importWriter(new File([blob], local.name), signal ?? new AbortController().signal);
  }
  const text =
    binary || officeLink.test(local.name)
      ? ''
      : new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const project = /\.opendoc$/i.test(local.name)
    ? (await import('../writer/model')).readWriter(text)
    : /\.opensheet$/i.test(local.name)
      ? (await import('../sheets/validate')).readNative(text)
      : /\.openslides$/i.test(local.name)
        ? (await import('../slides/model')).readDeck(text)
        : undefined;
  if (project && project.id !== local.id)
    throw Error('This is a different project. Import it as a separate copy.');
  if ((await digest(await binding.handle.getFile())) !== device)
    throw Error('Device changed again. Check the file.');
  signal?.throwIfAborted();
  // Protect the previous version even if automatic history is throttled or full.

  await putFile(
    { ...local, blob, size: blob.size, revision: crypto.randomUUID(), updatedAt: Date.now() },
    local,
    true,
  );
  return device;
}
