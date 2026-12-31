import { loadOffice } from '../../files/officeCopy';
import { textRuns, writeCopy, type Changes, type Source } from '../../slides/preserve';
import { Review, type Job } from './plan';
export async function office(job: Job, signal: AbortSignal) {
  const open = (blob: Blob) => loadOffice(new File([blob], job.name + '.' + job.ext), signal);
  const a = await open(job.left),
    b = await open(job.right);
  const r = new Review(job);
  const changes: Changes = new Map();
  const cells = a.format === 'xlsx';
  const label = (s: Source, i: number) => s.labels?.[i] ?? 'Slide ' + (i + 1);
  const lookup = new Map(b.paths.map((_, i) => [label(b, i), i]));
  for (const i of a.paths.keys()) {
    signal.throwIfAborted();
    const part = label(a, i),
      j = lookup.get(part);
    if (j === undefined) continue;
    const x = textRuns(a, i),
      y = textRuns(b, j);
    if (!cells && x.length !== y.length) continue;
    const key = (v: (typeof x)[number]) => (cells ? v.name : String(v.index));
    const map = new Map(y.map((v) => [key(v), v]));
    const edits = new Map<number, string>();
    for (const v of x) {
      const alt = map.get(key(v));
      if (!alt || v.name !== alt.name || v.text === alt.text) continue;
      if (r.add(part + ' · ' + (cells ? v.name : v.name + ' ' + (v.index + 1)), v.text, alt.text))
        edits.set(v.index, alt.text);
    }
    if (edits.size) changes.set(i, edits);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return r.result(
    cells
      ? 'Matches editable cells by visible sheet, address and type. Workspace formulas and styles stay in place.'
      : 'Matches editable text runs by position in corresponding parts with equal run counts. Check alignment. Workspace artwork and formatting stay in place.',
    job.chosen ? await writeCopy(a, changes, signal) : undefined,
  );
}
