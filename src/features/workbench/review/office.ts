import { alignRuns } from './alignRuns';
import { loadOffice } from '../../files/officeCopy';
import { textRuns, writeCopy, type Changes, type Source } from '../../slides/preserve';
import { Review, type Job } from './plan';
// Use presentation slide IDs, never display positions, after an insertion or move.
export function pairedParts(a: Source, b: Source) {
  const key = (s: Source, i: number) =>
    s.format
      ? s.labels?.[i]
      : (s.slideIds?.[i] ?? (a.slideIds || b.slideIds ? undefined : s.paths[i]));
  const lookup = new Map<string, number>();
  b.paths.forEach((_, i) => {
    const id = key(b, i);
    if (id) lookup.set(id, lookup.has(id) ? -1 : i);
  });
  return a.paths.map((_, i) => {
    const id = key(a, i),
      j = id ? lookup.get(id) : undefined;
    return j === -1 ? undefined : j;
  });
}
export async function office(job: Job, signal: AbortSignal) {
  const open = (blob: Blob) => loadOffice(new File([blob], job.name + '.' + job.ext), signal);
  const a = await open(job.left),
    b = await open(job.right);
  const r = new Review(job);
  const changes: Changes = new Map();
  let skipped = 0;
  const cells = a.format === 'xlsx';
  const label = (s: Source, i: number) => s.labels?.[i] ?? 'Slide ' + (i + 1);
  const pairs = pairedParts(a, b);
  for (const i of a.paths.keys()) {
    signal.throwIfAborted();
    const part =
        label(a, i) +
        (!a.format && pairs[i] !== undefined && pairs[i] !== i
          ? ' · incoming slide ' + (pairs[i]! + 1)
          : ''),
      j = pairs[i];
    if (j === undefined) {
      skipped++;
      continue;
    }
    const x = textRuns(a, i),
      y = textRuns(b, j);

    const key = (v: (typeof x)[number]) => (cells ? v.name : String(v.index));
    const aligned = cells ? undefined : alignRuns(x, y);
    skipped += aligned?.skipped ?? 0;
    const map = aligned?.matched ?? new Map(y.map((v) => [key(v), v]));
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
      : (!a.format
          ? a.slideIds
            ? 'Slide IDs anchor the comparison. '
            : 'Check slide file names because IDs are missing. '
          : '') +
          'Unchanged text anchors the comparison. Check alignment before choosing replacements. Workspace artwork and formatting stay in place. Unmatched parts, runs or groups skipped · ' +
          skipped,
    job.chosen ? await writeCopy(a, changes, signal) : undefined,
  );
}
