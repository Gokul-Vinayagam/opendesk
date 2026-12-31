import { memoryPairs, changedValues } from './memory';
const slot = /\{\{([\p{L}\p{N}_-]{1,40})\}\}/gu;
function compile(from: string, to: string) {
  const keys = [...from.matchAll(slot)].map((m) => m[1]);
  const literals = from.split(/\{\{[\p{L}\p{N}_-]{1,40}\}\}/gu);
  if (
    keys.length > 8 ||
    new Set(keys).size !== keys.length ||
    literals.slice(1, -1).some((s) => !s) ||
    !literals.some((s) => s.trim()) ||
    changedValues(from, to).length
  )
    throw Error(
      'Check template pairs. Keep values and fields intact and separate unique fields with text.',
    );
  return (source: string) => {
    if (!source.startsWith(literals[0]) || !source.endsWith(literals.at(-1)!)) return;
    let pos = literals[0].length;
    const values = new Map<string, string>();
    for (const [i, key] of keys.entries()) {
      const edge =
        i === keys.length - 1
          ? source.length - literals[i + 1].length
          : source.indexOf(literals[i + 1], pos);
      if (edge <= pos || edge - pos > 120) return;
      const v = source.slice(pos, edge);
      if (v.trim() !== v || /[{}]/.test(v)) return;
      values.set(key, v);
      pos = edge + literals[i + 1].length;
    }
    return to.replace(slot, (_, key: string) => values.get(key)!);
  };
}
export function translatePatterns(text: string, raw: string, reverse = false) {
  const pairs = memoryPairs(raw, reverse);
  const templates = [...pairs].filter(([k]) => k.match(slot)).map(([k, v]) => compile(k, v));
  if (!templates.length || templates.length > 100)
    throw Error('Use 1–100 template pairs with named fields.');
  let matched = 0,
    total = text.length,
    budget = 1000000;
  const result = text.replace(/[^\r\n\t]+/g, (line) => {
    const key = line.trim().normalize('NFC');
    if (!key || key.length > 2000) return line;
    const exact = pairs.get(key);
    let replacement = exact;
    if (!exact)
      for (const f of templates) {
        if (--budget < 0) throw Error('Try fewer template pairs or lines.');
        const value = f(key);
        if (value === undefined) continue;
        if (replacement !== undefined && replacement !== value)
          throw Error('Ambiguous translation. Narrow the matching templates.');
        replacement = value;
      }
    if (replacement === undefined) return line;
    total += replacement.length - line.trim().length;
    if (total > 200000) throw Error('Translate fewer lines.');
    matched++;
    return line.replace(line.trim(), () => replacement);
  });
  return { result, matched };
}
export function conflictingFigures(lines: string[]) {
  const groups = new Map<string, { line: string; row: number }[]>();
  for (const [i, line] of lines.entries()) {
    if (!/\p{Nd}/u.test(line) || !/\p{L}/u.test(line)) continue;
    const key = line
      .trim()
      .normalize()
      .replace(/\s+/g, ' ')
      .replace(/[+\-−]?\p{Nd}+(?:[,.]\p{Nd}+)*%?/gu, '#')
      .toLowerCase();
    const group = groups.get(key) ?? [];
    group.push({ line, row: i + 1 });
    groups.set(key, group);
  }
  return [...groups.values()]
    .filter(
      (g) =>
        new Set(g.map((o) => o.line.match(/[+\-−]?\p{Nd}+(?:[,.]\p{Nd}+)*%?/gu)?.join('|'))).size >
        1,
    )
    .flatMap((g) => g.map((o) => '[' + o.row + '] ' + o.line));
}
