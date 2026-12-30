import type { Value } from './model';
function value(input: string): Value {
  const s = input.trim();
  if (/^"(?:[^"]|"")*"$/.test(s)) return s.slice(1, -1).replaceAll('""', '"');
  if (/^(true|false)$/i.test(s)) return s.toUpperCase() === 'TRUE';
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(s) && Number.isFinite(Number(s)))
    return Number(s);
  throw Error('#VALUE!');
}
export function constant(source: string, charge: (n: number) => void) {
  if (!source.startsWith('{') || !source.endsWith('}')) throw Error('#VALUE!');
  const rows: Value[][] = [];
  let start = 1,
    quoted = false,
    row: Value[] = [];
  for (let i = 1; i < source.length; i++) {
    const c = source[i];
    if (c === '"') {
      if (quoted && source[i + 1] === '"') i++;
      else quoted = !quoted;
    }
    if (quoted || ![';', ',', '}'].includes(c)) continue;
    if (c === '}' && i !== source.length - 1) throw Error('#VALUE!');
    row.push(value(source.slice(start, i)));
    start = i + 1;
    if (c !== ',') {
      if (rows.length && row.length !== rows[0].length) throw Error('#VALUE!');
      rows.push(row);
      row = [];
    }
  }
  if (quoted || !rows.length) throw Error('#VALUE!');
  charge(rows.length * rows[0].length);
  return rows;
}
