import type { Value } from './model';
import type { ArrayContext } from './arrayInput';
type Range = (source: string) => Value[][];
const fail = (): never => {
  throw Error('#VALUE!');
};
function literal(s: string) {
  if (/^"(?:[^"]|"")*"$/.test(s)) return s.slice(1, -1).replaceAll('""', '"');
  if (/^-?\d+(?:\.\d+)?$/.test(s)) return Number(s);
  return fail();
}
export function flag(s?: string) {
  if (!s || /^(0|false)$/i.test(s)) return false;
  if (/^(1|true)$/i.test(s)) return true;
  return fail();
}
export function textSplit(args: string[], range: Range, charge: ArrayContext['charge']) {
  const [ref, col, row, skip, mode, pad] = args;
  if (!ref || args.length > 6 || (!col && !row) || (mode && !/^[01]$/.test(mode))) return fail();
  const source = ref.startsWith('"') ? [[literal(ref)]] : range(ref);
  if (source.length !== 1 || source[0].length !== 1) return fail();
  const text = String(source[0][0]),
    x = col ? delimiters(col) : [],
    y = row ? delimiters(row) : [];
  function delimiters(s: string) {
    const result = s.startsWith('{') ? range(s).flat().map(String) : [String(literal(s))];
    if (result.length > 32 || result.some((d) => !d || d.length > 256)) return fail();
    return result;
  }
  if ((!x.length && !y.length) || text.length > 50000) return fail();
  const ignore = flag(skip),
    fill = pad ? literal(pad) : '#N/A';
  function delimiter(items: string[]) {
    if (!items.length) return '';
    if (items.length === 1 && mode !== '1') return items[0];
    const pattern = items.map((d) => d.replace(/[.*+?^\x24{}()|[\]\\]/g, '\\$&')).join('|');
    return new RegExp(pattern, mode === '1' ? 'iu' : 'u');
  }
  const split = (s: string, d: string | RegExp) =>
    (d ? s.split(d) : [s]).filter((v) => !ignore || v !== '');
  const across = delimiter(x),
    down = delimiter(y);
  const data = split(text, down)
    .map((r) => split(r, across))
    .filter((r) => r.length);
  if (!data.length) throw Error('#CALC!');
  const width = data.reduce((w, r) => Math.max(w, r.length), 0);
  charge(data.length * width);
  return data.map((r) => Array.from({ length: width }, (_, i) => r[i] ?? fill));
}
export function wrap(
  name: string,
  rows: Value[][],
  args: string[],
  charge: ArrayContext['charge'],
) {
  const n = Number(args[1]),
    fill = args[2] ? literal(args[2]) : '#N/A';
  if ((rows.length > 1 && rows[0].length > 1) || !Number.isInteger(n) || n <= 0 || args.length > 3)
    return fail();
  const cells = rows.flat(),
    size = Math.ceil(cells.length / n),
    vertical = name === 'WRAPCOLS';
  charge(n * size);
  return Array.from({ length: vertical ? n : size }, (_, r) =>
    Array.from(
      { length: vertical ? size : n },
      (_, c) => cells[vertical ? c * n + r : r * n + c] ?? fill,
    ),
  );
}
export function sortBy(rows: Value[][], args: string[], range: Range) {
  if (args.length < 2 || args.length > 33) return fail();
  let horizontal = false;
  const keys: { column: Value[][]; sign: number }[] = [];
  for (let i = 1; i < args.length; i += 2) {
    const column = range(args[i]),
      sign = Number(args[i + 1] || 1);
    if (i === 1)
      horizontal =
        column.length === 1 &&
        column[0].length === rows[0].length &&
        (rows.length > 1 || column[0].length > 1);
    if (
      (horizontal
        ? column.length !== 1 || column[0].length !== rows[0].length
        : column.length !== rows.length || column[0].length !== 1) ||
      Math.abs(sign) !== 1
    )
      return fail();
    keys.push({ column, sign });
  }
  const compare = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare;
  const indices = Array.from(
    { length: horizontal ? rows[0].length : rows.length },
    (_, i) => i,
  ).sort((i, j) => {
    for (const { column, sign } of keys) {
      const x = horizontal ? column[0][i] : column[i][0],
        y = horizontal ? column[0][j] : column[j][0],
        order =
          typeof x === 'number' && typeof y === 'number' ? x - y : compare(String(x), String(y));
      if (order) return sign * order;
    }
    return 0;
  });
  return horizontal ? rows.map((r) => indices.map((i) => r[i])) : indices.map((i) => rows[i]);
}
export function unique(rows: Value[][], args: string[]) {
  if (args.length > 3) return fail();
  const byCol = flag(args[1]),
    once = flag(args[2]);
  const transpose = (data: Value[][]) => data[0].map((_, c) => data.map((r) => r[c]));
  const groups = new Map<string, { row: Value[]; count: number }>();
  for (const row of byCol ? transpose(rows) : rows) {
    const key = JSON.stringify(row).toLowerCase(),
      seen = groups.get(key);
    if (seen) seen.count++;
    else groups.set(key, { row, count: 1 });
  }
  const out = [...groups.values()].filter((x) => !once || x.count === 1).map((x) => x.row);
  if (!out.length) throw Error('#CALC!');
  return byCol ? transpose(out) : out;
}
