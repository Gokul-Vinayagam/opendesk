import { lookupArray } from './lookupArray';
import { forecast } from './forecast';
import { inverse } from './inverse';
import { matrixTools } from './matrixTools';
import { includeMask } from './mask';
import { elementWise } from './elementWise';
import { flag, sortBy, textSplit, unique, wrap } from './advancedArrays';
import { address, rangeOf, type Sheet, type Value } from './model';
import { arrayFormula, block, splitArgs, reshape, type ArrayContext } from './arrayInput';
export { arrayNames, arrayFormula } from './arrayInput';
function matrix(name: string, args: string[], ctx: ArrayContext, depth = 0): Value[][] {
  if (depth > 24) throw Error('#DEPTH!');
  const { charge } = ctx;
  const [source, option, order] = args;
  function range(expression: string) {
    return elementWise(expression, leaf, charge);
  }
  function leaf(ref: string) {
    const expr = ('=' + ref).match(arrayFormula);
    return expr
      ? matrix(expr[1].toUpperCase(), splitArgs(expr[2]), ctx, depth + 1)
      : block(ref, ctx);
  }
  if (name === 'XLOOKUP') return lookupArray(args, range, ctx);
  if (name === 'TREND' || name === 'GROWTH') return forecast(name, args, range, charge);
  if (name === 'VSTACK' || name === 'HSTACK') {
    const list = args.map(range),
      vertical = name === 'VSTACK';
    const height = vertical
      ? list.reduce((n, x) => n + x.length, 0)
      : Math.max(...list.map((x) => x.length));
    const width = vertical
      ? Math.max(...list.map((x) => x[0].length))
      : list.reduce((n, x) => n + x[0].length, 0);
    charge(height * width);
    if (vertical)
      return list.flatMap((x) =>
        x.map((row) => row.concat(Array<string>(width - row.length).fill('#N/A'))),
      );
    return Array.from({ length: height }, (_, i) =>
      list.flatMap((x) => x[i] ?? Array<string>(x[0].length).fill('#N/A')),
    );
  }
  if (name === 'SEQUENCE') {
    const [h, w, start, step] = Array.from({ length: 4 }, (_, i) => {
      const input = args[i];
      if (!input) return 1;
      if (Number.isFinite(Number(input))) return Number(input);
      const value = range(input);
      if (value.length !== 1 || value[0].length !== 1) throw Error('#VALUE!');
      return Number(value[0][0]);
    });
    if (
      args.length > 4 ||
      !source ||
      ![h, w].every((x) => Number.isInteger(x) && x > 0) ||
      !Number.isFinite(start + step * h * w)
    )
      throw Error('#VALUE!');
    charge(h * w);
    return Array.from({ length: h }, (_, i) =>
      Array.from({ length: w }, (_, j) => start + (i * w + j) * step),
    );
  }
  if (['FREQUENCY', 'MMULT', 'MUNIT', 'TRIMRANGE'].includes(name))
    return matrixTools(name, args, range, charge);
  if (name === 'TEXTSPLIT') return textSplit(args, range, charge);
  const rows = range(source);
  if (name === 'MINVERSE') {
    if (args.length !== 1) throw Error('#VALUE!');
    return inverse(rows, charge);
  }
  if (name === 'SORTBY') return sortBy(rows, args, range);
  if (name === 'WRAPROWS' || name === 'WRAPCOLS') return wrap(name, rows, args, charge);
  if (!['FILTER', 'SORT', 'UNIQUE', 'TRANSPOSE'].includes(name))
    return reshape(name, rows, args, charge);
  if (name === 'FILTER') {
    if (!option || args.length > 3 || (order !== undefined && !/^"[^"]*"$/.test(order)))
      throw Error('#VALUE!');
    let horizontal: boolean | undefined;
    const mask = includeMask(option, range, rows.length, rows[0].length, (v) => {
      if (horizontal !== undefined && v !== horizontal) throw Error('#VALUE!');
      horizontal = v;
    });
    const out = horizontal
      ? rows.map((row) => row.filter((_, j) => mask[j])).filter((row) => row.length)
      : rows.filter((_, i) => mask[i]);
    return out.length ? out : [[order?.slice(1, -1) ?? '#CALC!']];
  }
  if (name === 'SORT') {
    const across = flag(args[3]);
    const entries = across ? rows[0].map((_, i) => rows.map((r) => r[i])) : rows;
    const col = Number(option || 1) - 1,
      sign = Number(order || 1);
    if (
      args.length > 4 ||
      !Number.isInteger(col) ||
      col < 0 ||
      col >= entries[0].length ||
      Math.abs(sign) !== 1
    )
      throw Error('#VALUE!');
    const compare = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare;
    entries.sort((a, b) => {
      const x = a[col],
        y = b[col];
      return (
        sign *
        (typeof x === 'number' && typeof y === 'number' ? x - y : compare(String(x), String(y)))
      );
    });
    return across ? rows.map((_, i) => entries.map((col) => col[i])) : entries;
  }
  if (name === 'TRANSPOSE' && args.length !== 1) throw Error('#VALUE!');
  if (name === 'TRANSPOSE') return rows[0].map((_, i) => rows.map((row) => row[i]));
  return unique(rows, args);
}
export function spill(
  match: RegExpMatchArray,
  ctx: ArrayContext,
  register: (rows: Value[][]) => void,
  sheet: Sheet,
  r: number,
  c: number,
  out: Record<string, Value>,
) {
  const rows = matrix(match[1].toUpperCase(), splitArgs(match[2]), ctx);
  const bottom = r + rows.length - 1,
    right = c + rows[0].length - 1;
  if (
    bottom > 50000 ||
    right > 1000 ||
    sheet.merges.some((m) => {
      const { s, e } = rangeOf(m);
      return s.r < bottom && s.c < right && e.r >= r - 1 && e.c >= c - 1;
    })
  )
    return '#SPILL!';
  const pending: Record<string, Value> = {};
  for (const [i, row] of rows.entries())
    for (const [j, v] of row.entries()) {
      if (!i && !j) continue;
      const key = address(r + i - 1, c + j - 1);
      if (sheet.cells[key]?.input || Object.hasOwn(out, key)) return '#SPILL!';
      pending[key] = v;
    }
  register(rows);
  Object.assign(out, pending);
  return rows[0][0];
}
