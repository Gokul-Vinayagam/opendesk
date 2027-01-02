export const officeLink = /\.(docx|pptx|xlsx)$/i;

// Use the same package reader as the Office text editor. Sync the original
// bytes, never a reconstructed package with unsupported parts stripped.
export async function checkOfficeLink(
  local: { name: string; blob: Blob },
  device: File,
  signal?: AbortSignal,
) {
  if (!officeLink.test(local.name) && !officeLink.test(device.name)) return;
  if (
    !officeLink.test(local.name) ||
    local.name.slice(-5).toLowerCase() !== device.name.slice(-5).toLowerCase()
  )
    throw Error('Select matching Office file types.');
  if (Math.max(device.size, local.blob.size) > 30000000)
    throw Error('Link Office documents up to 30 MB each.');
  const stop = signal ?? new AbortController().signal;
  const { loadOffice } = await import('../files/officeCopy');
  for (const file of [new File([local.blob], local.name), device]) {
    stop.throwIfAborted();
    const source = await loadOffice(file, stop);
    if (!source.paths.length || source.paths.some((p) => !source.entries[p]))
      throw Error('Office content missing. Save a separate copy.');
  }
  stop.throwIfAborted();
}
