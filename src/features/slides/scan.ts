import { patchSlide, textGroups, type Changes, type Source } from './preserve';
import { replaceGroup } from './phrase';
import { updateSheet } from '../files/officeCopy';
type Options = {
  find: string;
  replacement: string;
  exact: boolean;
  part?: number;
  join?: boolean;
  whole?: boolean;
};
export async function scan(
  source: Source,
  changes: Changes,
  options: Options,
  signal: AbortSignal,
) {
  const { find, replacement, exact, part } = options;
  if (!find) throw Error('Enter text to find.');
  const literal = find.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(
    options.whole ? '(?<![\\p{L}\\p{M}\\p{N}_])' + literal + '(?![\\p{L}\\p{M}\\p{N}_])' : literal,
    exact ? 'gu' : 'giu',
  );
  const next = new Map(changes);
  const hits: {
    section: number;
    index: number;
    indices?: number[];
    count: number;
    offset: number;
    label: string;
    before: string;
    after: string;
  }[] = [];
  let count = 0,
    total = 0;
  const charge = () => {
    if (++count > 25000 || (total += replacement.length) > 4000000)
      throw Error('Narrow this search to fewer matches.');
  };
  for (const [section, path] of source.paths.entries()) {
    if (part !== undefined && section !== part) continue;
    await new Promise((r) => setTimeout(r, 0));
    signal.throwIfAborted();
    const edits = new Map(changes.get(section));
    let affected = false,
      offset = 0;
    for (const group of textGroups(source, section, !!options.join)) {
      const hit = replaceGroup(group, edits, pattern, replacement, charge);
      if (hit) {
        const run = group[0];
        affected = true;
        hits.push({
          ...hit,
          section,
          index: run.index,
          offset: offset - (offset % 80),
          label: (source.labels?.[section] ?? 'Slide ' + (section + 1)) + ' · ' + run.name,
        });
      }
      offset += group.length;
    }
    if (!affected) continue;
    if (source.format === 'xlsx') updateSheet(source, section, edits);
    else patchSlide(source.entries[path], edits, source.format === 'docx');
    if (edits.size) next.set(section, edits);
    else next.delete(section);
  }
  return { hits, count, next, original: changes };
}
