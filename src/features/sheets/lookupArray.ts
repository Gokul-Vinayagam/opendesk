import type { Value } from './model';
import { locate } from './modern';
import { arrayFormula, type ArrayContext } from './arrayInput';
type Grid = Value[][];
const fail = (): never => {
  throw Error('#VALUE!');
};
export function lookupArray(args: string[], range: (s: string) => Grid, ctx: ArrayContext) {
  if (args.length < 3 || args.length > 6 || !args[1] || !args[2]) return fail();
  function read(s: string) {
    // Let the regular parser resolve named ranges and scalar functions.
    if (
      ctx.evaluate &&
      ((/^[a-z_]\w*$/i.test(s) && !/^[a-z]+\d+$/i.test(s)) ||
        (/^[a-z.]+\(/i.test(s) && !arrayFormula.test('=' + s)))
    ) {
      const v = ctx.evaluate(s);
      const grid = Array.isArray(v) ? v : [[v]];
      if (
        !grid.length ||
        grid.some(
          (row) =>
            !Array.isArray(row) ||
            !row.length ||
            row.length !== grid[0].length ||
            row.some((x: unknown) => !['number', 'string', 'boolean'].includes(typeof x)),
        )
      )
        return fail();
      ctx.charge(grid.length * grid[0].length);
      return grid as Grid;
    }
    return range(s);
  }
  function scalar(s: string) {
    const values = read(s);
    if (values.length !== 1 || values[0].length !== 1) return fail();
    return values[0][0];
  }
  const key = args[0] ? scalar(args[0]) : '',
    keys = read(args[1]),
    values = read(args[2]);
  const vertical = keys[0].length === 1 && values.length === keys.length;
  if (!vertical && (keys.length !== 1 || values[0].length !== keys[0].length)) return fail();
  const index = locate(
    key,
    keys.flat(),
    args[4] ? scalar(args[4]) : 0,
    args[5] ? scalar(args[5]) : 1,
  );
  if (index < 0) return [[args[3] ? scalar(args[3]) : '#N/A']];
  const output = vertical ? [values[index]] : values.map((row) => [row[index]]);
  return output.map((row) => row.map((v) => (v === '' ? 0 : v)));
}
