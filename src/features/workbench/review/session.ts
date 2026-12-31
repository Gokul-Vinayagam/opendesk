import { getFile } from '../../../lib/storage';
import { saveReviewed } from '../../collections/revisions/batch';
import { workerRequest } from '../../converter/worker';
import { digest } from '../snapshot';
import { extension, type Job, type Input, type Result } from './plan';
async function run(job: Job, signal: AbortSignal) {
  signal.throwIfAborted();
  if (['docx', 'pptx', 'xlsx'].includes(job.ext))
    return (await import('./office')).office(job, signal);
  return workerRequest<Result>(
    () => new Worker(new URL('./version.worker.ts', import.meta.url), { type: 'module' }),
    job,
    signal,
    () => {},
  );
}
export type Request = { id: string; input: Input; hash?: string };
export async function begin({ id, input, hash }: Request, signal: AbortSignal) {
  const found = await getFile(id),
    ext = extension(input.name);
  if (!found || !ext || extension(found.name) !== ext)
    throw Error('Choose two saved versions of the same supported format.');
  const source = found;
  if (source.size > 30000000 || input.size > 30000000)
    throw Error('Use versions up to 30 MB each.');
  const right = new Blob([await input.arrayBuffer()]);
  if (right.size > 30000000) throw Error('Incoming version exceeds 30 MB.');
  const stamp = await digest(right);
  if (hash && stamp !== hash) throw Error('The incoming file changed. Reopen the comparison.');
  const name = Array.from(
    ('Merged ' + source.name.replace(/\.[^.]+$/, '')).replace(/[\\/:*?"<>|]/g, '-'),
  )
    .slice(0, 76)
    .join('')
    .trim();
  const job = { left: source.blob, right, ext, name, id: crypto.randomUUID() };
  const preview = await run(job, signal);
  async function commit(chosen: number[], draft: boolean, stop: AbortSignal) {
    if (!chosen.length) throw Error('Choose some incoming changes.');
    const result = await run({ ...job, chosen }, stop);
    if (!result.blob || JSON.stringify(result.items) !== JSON.stringify(preview.items))
      throw Error('The comparison changed. Review again.');
    if (stamp !== (await digest(new Blob([await input.arrayBuffer()]))))
      throw Error('The incoming version changed. Reopen the comparison.');
    stop.throwIfAborted();
    const output = {
      id: job.id,
      name: name + '.' + ext,
      blob: result.blob,
      count: chosen.length,
      samples: chosen.slice(0, 20).map((i) => preview.items[i]),
    };
    return saveReviewed([{ source, output }], draft);
  }
  const match = await digest(
    new Blob([ext, await digest(source.blob), stamp, JSON.stringify(preview.items)]),
  );
  return { match, preview, commit, pair: { left: source.blob, right } };
}
