import { type Binding, compare, pullUpdate, pushUpdate, supportsPull } from './deviceUpdate';

export async function syncCheck(
  binding: Binding,
  prior: string,
  signal: AbortSignal,
  profile?: File,
) {
  const current = await compare(binding, signal);
  signal.throwIfAborted();
  const { state, device, hash, file, local } = current;
  if (
    !supportsPull(local.name) ||
    !supportsPull(file.name) ||
    local.name.split('.').pop()?.toLowerCase() !== file.name.split('.').pop()?.toLowerCase()
  )
    throw Error('Use matching supported file extensions.');
  if (state === 'Both copies changed')
    throw Error('Both copies changed. Compare versions before resuming.');
  if (state === 'Same content') return { base: hash, pending: '', message: 'Both copies match.' };
  const mark = hash + ':' + device;
  if (prior !== mark)
    return {
      base: binding.base,
      pending: mark,
      message: state + '. Waiting for the next check before updating.',
    };
  const incoming = state === 'Device changed';
  const base = incoming
    ? await pullUpdate(binding, device, signal, profile)
    : await pushUpdate(binding, hash, signal, profile);
  return {
    base,
    pending: '',
    message: incoming
      ? 'Workspace updated. Previous version in Recovery.'
      : 'Device updated and verified.',
  };
}
