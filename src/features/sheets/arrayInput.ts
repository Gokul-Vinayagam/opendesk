import { rangeOf, type Value } from './model';
export const arrayNames = [
  'XLOOKUP',
  'TREND',
  'GROWTH',
  'FREQUENCY',
  'MMULT',
  'MINVERSE',
  'MUNIT',
  'TRIMRANGE',
  'SORTBY',
  'TEXTSPLIT',
  'WRAPROWS',
  'WRAPCOLS',
  'SEQUENCE',
  'UNIQUE',
  'SORT',
  'TRANSPOSE',
  'FILTER',
  'TAKE',
  'DROP',
  'HSTACK',
  'VSTACK',
  'CHOOSEROWS',
  'CHOOSECOLS',
  'TOROW',
  'TOCOL',
  'EXPAND',
];
export const arrayFormula = new RegExp(
  '^=\\s*(?:_xlfn\\.)?(?:_xlws\\.)?(' + arrayNames.join('|') + ')\\s*\\(([\\s\\S]*)\\)\\s*$',
  'i',
);
export function splitArgs(input: string) {
  const parts: string[] = [];
  let quote = '',
    depth = 0,
    start = 0;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (quote) {
      if (c === quote) {
        if (input[i + 1] === quote) i++;
        else quote = '';
      }
      continue;
    }
    if (c === '"' || c === "'") quote = c;
    if (c === '(' || c === '{') depth++;
    if ((c === ')' || c === '}') && --depth < 0) throw Error('#VALUE!');
    if (c === ',' && !depth) {
      parts.push(input.slice(start, i).trim());
      start = i + 1;
    }
  }
  if (quote || depth) throw Error('#VALUE!');
  parts.push(input.slice(start).trim());
  return parts;
}
export interface ArrayContext {
  evaluate?: (source: string) => unknown;
  charge: (n: number) => void;
  read: (r: number, c: number, sheet?: string) => Value;
  lookup: (r: number, c: number, sheet?: string) => Value[][];
}
export function block(ref: string, ctx: ArrayContext) {
  const parsed = /^(?:(?:'((?:[^']|'')+)'|([\w.]+))!)?([A-Z$0-9:]+)(#?)$/i.exec(ref);
  if (!parsed) throw Error('#VALUE!');
  const sheet = parsed[1]?.replaceAll("''", "'") ?? parsed[2];
  const { s, e } = rangeOf(parsed[3].replaceAll('$', ''));
  if (parsed[4]) {
    if (s.r !== e.r || s.c !== e.c) throw Error('#REF!');
    const rows = ctx.lookup(s.r + 1, s.c + 1, sheet);
    ctx.charge(rows.length * rows[0].length);
    return rows.map((row) => row.slice());
  }
  const h = e.r - s.r + 1,
    w = e.c - s.c + 1;
  ctx.charge(h * w);
  return Array.from({ length: h }, (_, i) =>
    Array.from({ length: w }, (_, j) => ctx.read(s.r + i + 1, s.c + j + 1, sheet)),
  );
}
function sliceIndex(value: string | undefined, size: number, take: boolean) {
  if (!value) return [0, size];
  const n = Number(value);
  if (!Number.isInteger(n) || (!n && take)) throw Error('#CALC!');
  if (!n) return [0, size];
  if (take) return n < 0 ? [Math.max(0, size + n), size] : [0, Math.min(n, size)];
  if (Math.abs(n) >= size) throw Error('#CALC!');
  return n < 0 ? [0, size + n] : [n, size];
}
export function reshape(
  name: string,
  rows: Value[][],
  args: string[],
  charge: ArrayContext['charge'],
) {
  const h = rows.length,
    w = rows[0].length;
  if (name === 'TAKE' || name === 'DROP') {
    if (args.length < 2 || args.length > 3) throw Error('#VALUE!');
    const [top, bottom] = sliceIndex(args[1], h, name === 'TAKE');
    const [left, right] = sliceIndex(args[2], w, name === 'TAKE');
    return rows.slice(top, bottom).map((row) => row.slice(left, right));
  }
  if (name === 'EXPAND') {
    const height = Number(args[1]),
      width = Number(args[2] || w);
    if (
      !Number.isInteger(height) ||
      !Number.isInteger(width) ||
      height < h ||
      width < w ||
      args.length > 4
    )
      throw Error('#VALUE!');
    charge(height * width);
    const fill = args[3] ?? '"#N/A"';
    if (!/^("[^"]*"|-?\d+(?:\.\d+)?)$/.test(fill)) throw Error('#VALUE!');
    const pad = fill.startsWith('"') ? fill.slice(1, -1) : Number(fill);
    return Array.from({ length: height }, (_, i) =>
      Array.from({ length: width }, (_, j) => rows[i]?.[j] ?? pad),
    );
  }
  if (name === 'TOROW' || name === 'TOCOL') {
    const ignore = args[1] || '0',
      scan = args[2] || '0';
    if (args.length > 3 || !/^[0123]$/.test(ignore) || !/^(1|0|true|false)$/i.test(scan))
      throw Error('#VALUE!');
    const list = /^(1|true)$/i.test(scan)
      ? rows[0].flatMap((_, i) => rows.map((r) => r[i]))
      : rows.flat();
    const cells = list.filter(
      (v) =>
        !(+ignore & 1 && v === '') &&
        !(
          +ignore & 2 &&
          typeof v === 'string' &&
          /^#(?:REF!|DIV\/0!|VALUE!|NAME\?|NUM!|NULL!|N\/A|CALC!|SPILL!)$/.test(v)
        ),
    );
    if (!cells.length) throw Error('#CALC!');
    return name === 'TOROW' ? [cells] : cells.map((v) => [v]);
  }
  const byRow = name === 'CHOOSEROWS';
  const size = byRow ? h : w;
  if (args.length < 2) throw Error('#VALUE!');
  const ids = args.slice(1).map((v) => {
    const n = Number(v);
    if (!Number.isInteger(n) || !n || Math.abs(n) > size) throw Error('#VALUE!');
    return n > 0 ? n - 1 : size + n;
  });
  charge(ids.length * (byRow ? w : h));
  return byRow ? ids.map((i) => rows[i].slice()) : rows.map((row) => ids.map((i) => row[i]));
}
