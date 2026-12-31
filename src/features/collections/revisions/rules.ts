import { replaceGroup } from '../../slides/phrase';
import { memoryPairs } from '../../workbench/memory';

export type Rules = {
  mode: 'single' | 'pairs' | 'duplicates';
  find: string;
  value: string;
  pairs: string;
  whole: boolean;
  forms: boolean;
};
export const initial: Rules = {
  mode: 'single',
  find: '',
  value: '',
  pairs: '',
  whole: false,
  forms: false,
};
export type Sample = { where: string; before: string; after: string };
type Run = { text: string; index: number; name: string };
const word = '[\\p{L}\\p{M}\\p{N}_]';
function excerpt(text: string, i: number, n: number) {
  const a = Math.max(0, i - 32),
    b = i + Math.min(n, 100) + 32;
  return (a ? '…' : '') + text.slice(a, b) + (b < text.length ? '…' : '');
}
export class Revision {
  count = 0;
  samples: Sample[] = [];
  private growth = 0;
  private pattern: RegExp;
  private pairs: Map<string, string>;
  constructor(readonly rules: Rules) {
    const { mode, find, value, whole } = rules;
    this.pairs = mode === 'pairs' ? memoryPairs(rules.pairs) : new Map([[find, value]]);
    if (mode === 'duplicates') {
      this.pattern = new RegExp(
        '(?<!' + word + ')([\\p{L}\\p{M}]{1,64})(?:[ \\t]+\\1)+(?!' + word + ')',
        'gu',
      );
      return;
    }
    if (!this.pairs.size || this.pairs.size > 100) throw Error('Use 1–100 distinct pairs.');
    for (const [key, v] of this.pairs) {
      if (!key || key.length > 300 || v.length > 500 || /[\p{Cc}\p{Cs}]/u.test(key + v))
        throw Error(
          'Use single lines with 1–300 search characters and up to 500 replacement characters.',
        );
    }
    if ([...this.pairs].every(([k, v]) => k === v)) throw Error('Enter a different replacement.');
    const keys = [...this.pairs.keys()]
      .sort((a, b) => b.length - a.length)
      .map((k) => k.replace(/[.*+?^$()|[\]{}\\]/g, '\\$&'))
      .join('|');
    this.pattern = new RegExp(
      whole ? '(?<!' + word + ')(?:' + keys + ')(?!' + word + ')' : keys,
      'gu',
    );
  }
  group(runs: Run[], changes: Map<number, string>, where: string) {
    let start = -1,
      from = 0,
      to = 0;
    const result = replaceGroup(
      runs,
      changes,
      this.pattern,
      (m) => {
        const value = this.rules.mode === 'duplicates' ? m[1] : this.pairs.get(m[0])!;
        if (m[0] !== value && start < 0) {
          start = m.index ?? 0;
          from = m[0].length;
          to = value.length;
        }
        this.growth += Math.max(0, value.length - m[0].length);
        return value;
      },
      () => {
        if (++this.count > 10000 || this.growth > 1000000)
          throw Error('Too many changes. Narrow the search.');
      },
    );
    if (result && this.samples.length < 3)
      this.samples.push({
        where: where.slice(0, 120),
        before: excerpt(result.before, start, from),
        after: excerpt(result.after, start, to),
      });
  }
  line(text: string, where: string) {
    if (!text) return text;
    const edits = new Map<number, string>();
    this.group([{ text, index: 0, name: where }], edits, where);
    return edits.get(0) ?? text;
  }
  rich(parts: { text: string }[], where: string) {
    const edits = new Map<number, string>();
    this.group(
      parts.map(({ text }, index) => ({ text, index, name: where })),
      edits,
      where,
    );
    for (const [i, text] of edits) parts[i].text = text;
  }
}
