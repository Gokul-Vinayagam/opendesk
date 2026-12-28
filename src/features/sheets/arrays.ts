import { address, rangeOf, type Sheet, type Value } from './model';
export const arrayNames = ['SEQUENCE', 'UNIQUE', 'SORT', 'TRANSPOSE', 'FILTER'];
export const arrayFormula =
  /^=\s*(?:_xlfn\.)?(?:_xlws\.)?(SEQUENCE|UNIQUE|SORT|TRANSPOSE|FILTER)\s*\((.*)\)\s*$/i;
type Read = (row: number, col: number) => Value;
function matrix(name: string, args: string[], get: Read, charge: (n: number) => void): Value[][] {
  const [source, option, order] = args;
  function range(ref: string) {
    const { s, e } = rangeOf(ref.replaceAll('$', ''));
    const h = e.r - s.r + 1,
      w = e.c - s.c + 1;
    charge(h * w);
    return Array.from({ length: h }, (_, i) =>
      Array.from({ length: w }, (_, j) => get(s.r + i + 1, s.c + j + 1)),
    );
  }
  if (name === 'SEQUENCE') {
    const [h, w, start, step] = Array.from({ length: 4 }, (_, i) => Number(args[i] || 1));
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
  const rows = range(source);
  if (name === 'FILTER') {
    const rule = option?.match(/^([A-Z$0-9:]+)\s*(>=|<=|<>|=|>|<)\s*(-?\d+(?:\.\d+)?|"[^"]*")$/i);
    if (!rule || args.length > 3 || (order !== undefined && !/^"[^"]*"$/.test(order)))
      throw Error('#VALUE!');
    const values = range(rule[1]);
    if (values.length !== rows.length || values[0].length !== 1) throw Error('#VALUE!');
    const test = rule[3].startsWith('"') ? rule[3].slice(1, -1).toLowerCase() : Number(rule[3]);
    const out = rows.filter((_, i) => {
      const v =
        typeof test === 'string' ? String(values[i][0]).toLowerCase() : Number(values[i][0]);
      return rule[2] === '='
        ? v === test
        : rule[2] === '<>'
          ? v !== test
          : rule[2] === '>'
            ? v > test
            : rule[2] === '<'
              ? v < test
              : rule[2] === '>='
                ? v >= test
                : v <= test;
    });
    return out.length ? out : [[order?.slice(1, -1) ?? '#CALC!']];
  }
  if (name === 'SORT') {
    const col = Number(option || 1) - 1,
      sign = Number(order || 1);
    if (
      args.length > 3 ||
      !Number.isInteger(col) ||
      col < 0 ||
      col >= rows[0].length ||
      Math.abs(sign) !== 1
    )
      throw Error('#VALUE!');
    const compare = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare;
    return rows.sort((a, b) => {
      const x = a[col],
        y = b[col];
      return (
        sign *
        (typeof x === 'number' && typeof y === 'number' ? x - y : compare(String(x), String(y)))
      );
    });
  }
  if (args.length !== 1) throw Error('#VALUE!');
  if (name === 'TRANSPOSE') return rows[0].map((_, i) => rows.map((row) => row[i]));
  const seen = new Set<string>();
  return rows.filter((row) => {
    const key = JSON.stringify(row).toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
export function spill(
  match: RegExpMatchArray,
  get: Read,
  charge: (n: number) => void,
  sheet: Sheet,
  r: number,
  c: number,
  out: Record<string, Value>,
) {
  const rows = matrix(
    match[1].toUpperCase(),
    match[2].split(',').map((v) => v.trim()),
    get,
    charge,
  );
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
  Object.assign(out, pending);
  return rows[0][0];
}
