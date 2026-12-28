import { patchSlide, textRuns, type Changes, type Source } from './preserve';
import { updateSheet } from '../files/officeCopy';
type Options = { find: string; replacement: string; exact: boolean; part?: number };
export async function scan(
  source: Source,
  changes: Changes,
  options: Options,
  signal: AbortSignal,
) {
  const { find, replacement, exact, part } = options;
  if (!find) throw Error('Enter text to find.');
  const pattern = new RegExp(find.replace(/[.*+?^$()|[\]\\]/g, '\\$&'), exact ? 'gu' : 'giu');
  const next = new Map(changes);
  const hits: {
    section: number;
    index: number;
    count: number;
    offset: number;
    label: string;
    before: string;
    after: string;
  }[] = [];
  let count = 0,
    total = 0;
  for (const [section, path] of source.paths.entries()) {
    if (part !== undefined && section !== part) continue;
    await new Promise((r) => setTimeout(r, 0));
    signal.throwIfAborted();
    const edits = new Map(changes.get(section));
    let affected = false;
    for (const [i, run] of textRuns(source, section).entries()) {
      const before = edits.get(run.index) ?? run.text;
      const previous = count;
      const after = before.replace(pattern, () => {
        if (++count > 25000 || (total += replacement.length) > 4000000)
          throw Error('Narrow this search to fewer matches.');
        return replacement;
      });
      if (after === before) {
        count = previous;
        continue;
      }
      affected = true;
      if (hits.length < 25000)
        hits.push({
          section,
          index: run.index,
          count: count - previous,
          offset: i - (i % 80),
          label: (source.labels?.[section] ?? 'Slide ' + (section + 1)) + ' · ' + run.name,
          before: before.slice(0, 160),
          after: after.slice(0, 160),
        });
      if (after === run.text) edits.delete(run.index);
      else edits.set(run.index, after);
    }
    if (!affected) continue;
    if (source.format === 'xlsx') updateSheet(source, section, edits);
    else patchSlide(source.entries[path], edits, source.format === 'docx');
    if (edits.size) next.set(section, edits);
    else next.delete(section);
  }
  return { hits, count, next, original: changes };
}
