import { digest, limit } from './snapshot';
import { createTextFile, getFile, listCards, putFile } from '../../lib/storage';
export const supported =
  /\.(docx|rtf|odt|pptx|xlsx|opensheet|openslides|opendoc|pdf|txt|md|csv|tsv|ods|odp|xls|ppt|png|jpe?g|webp)$/i;
const prefix = /^[a-f0-9]{64}--/;
const native = /\.(opendoc|opensheet|openslides)$/i;
type Candidate = Pick<File, 'name' | 'size' | 'type' | 'arrayBuffer'>;
export type Intake = {
  source: Candidate;
  name: string;
  hash: string;
  status: 'Already here' | 'Duplicate' | 'New' | 'Different copy' | 'Blocked' | 'Saved';
  detail?: string;
  localId?: string;
};
export function available(row: Intake) {
  return row.status === 'New' || row.status === 'Different copy';
}
export async function inspectFiles(
  files: Candidate[],
  signal: AbortSignal,
  progress: (s: string) => void,
) {
  if (!files.length || files.length > 30 || files.reduce((t, f) => t + f.size, 0) > 120000000)
    throw Error('Choose 1–30 files up to 120 MB combined.');
  const cards = await listCards(),
    results: Intake[] = [],
    seen = new Set<string>();
  const local = new Map<string, string>();
  let bytes = 0;
  for (const source of files) {
    signal.throwIfAborted();
    const name = source.name.replace(prefix, '');
    progress('Comparing ' + (results.length + 1) + ' of ' + files.length);
    try {
      if (!supported.test(name) || /[\\/]/.test(name)) throw Error('Unsupported name or format.');
      if (source.size > limit || (native.test(name) && source.size > 30000000))
        throw Error('Over the size limit.');
      const hash = await digest(new Blob([await source.arrayBuffer()]));
      signal.throwIfAborted();
      if (prefix.test(source.name) && !source.name.startsWith(hash + '--'))
        throw Error('Snapshot contents changed.');
      const key = hash + '--' + name;
      const same = cards.filter((f) => f.name === name);
      let status: Intake['status'] = seen.has(key)
        ? 'Duplicate'
        : same.length
          ? 'Different copy'
          : 'New';
      if (status !== 'Duplicate')
        for (const card of same) {
          if (card.size !== source.size) continue;
          if (!local.has(card.id)) {
            const f = await getFile(card.id);
            if (!f) continue;
            bytes += f.size;
            if (bytes > 240000000) throw Error('Compare fewer files at once.');
            local.set(card.id, await digest(f.blob));
          }
          if (local.get(card.id) === hash) {
            status = 'Already here';
            break;
          }
        }
      seen.add(key);
      results.push({
        source,
        name,
        hash,
        status,
        localId: same.length === 1 ? same[0].id : undefined,
      });
    } catch (e) {
      signal.throwIfAborted();
      results.push({
        source,
        name,
        hash: '',
        status: 'Blocked',
        detail: e instanceof Error ? e.message : 'Cannot read this file.',
      });
    }
  }
  signal.throwIfAborted();
  return results;
}
export async function saveCandidate(row: Intake, signal: AbortSignal) {
  if (!available(row)) throw Error('Choose an available copy.');
  signal.throwIfAborted();
  const { source, name } = row;
  const blob = new Blob([await source.arrayBuffer()], {
    type: source.type || 'application/octet-stream',
  });
  if ((await digest(blob)) !== row.hash) throw Error('File changed. Check the selection again.');
  signal.throwIfAborted();
  const file = { ...createTextFile(name), type: blob.type, blob, size: blob.size };
  if (native.test(name)) {
    const { copyProject } = await import('./templateFile');
    signal.throwIfAborted();
    return copyProject(file, name.replace(/\.[^.]+$/, '').slice(0, 80));
  }
  await putFile(file);
  return file;
}
