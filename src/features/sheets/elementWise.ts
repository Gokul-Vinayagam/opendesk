import { constant } from './arrayConstant';
import type { Value } from './model';
type Grid = Value[][];
function apply(a: Value, b: Value, op: string): Value {
  if (typeof a === 'string' && a.startsWith('#')) return a;
  if (typeof b === 'string' && b.startsWith('#')) return b;
  if (op === '&') {
    if (String(a).length + String(b).length > 32767) return '#VALUE!';
    return String(a) + String(b);
  }
  const x = Number(a),
    y = Number(b);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return '#VALUE!';
  if (op === '/' && !y) return '#DIV/0!';
  const v = op === '+' ? x + y : op === '-' ? x - y : op === '*' ? x * y : x / y;
  return Number.isFinite(v) ? v : '#NUM!';
}
// Process arithmetic inside array arguments, respecting quoted sheet names and nested calls.
export function elementWise(
  source: string,
  leaf: (s: string) => Grid,
  charge: (n: number) => void,
) {
  let nodes = 0,
    characters = 0;
  function parse(raw: string, depth: number): Grid {
    if (++nodes > 100 || depth > 24) throw Error('#DEPTH!');
    const s = raw.trim();
    if (!s) throw Error('#VALUE!');
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(s) && Number.isFinite(Number(s)))
      return [[Number(s)]];
    if (/^"(?:[^"]|"")*"$/.test(s)) return [[s.slice(1, -1).replaceAll('""', '"')]];
    let quote = '',
      level = 0,
      cut = -1,
      rank = 4,
      last = '';
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (quote) {
        if (c === quote) {
          if (s[i + 1] === quote) i++;
          else quote = '';
        }
        continue;
      }
      if (c === "'" || c === '"') quote = c;
      else if (c === '(' || c === '{') level++;
      else if (c === ')' || c === '}') level--;
      else if (!level && last && !'+-*/&'.includes(last) && '+-*/&'.includes(c)) {
        const p = c === '&' ? 1 : '+-'.includes(c) ? 2 : 3;
        if (p <= rank) {
          rank = p;
          cut = i;
        }
      }
      if (c.trim()) last = c;
    }
    if (quote || level) throw Error('#VALUE!');
    if (cut === -1) {
      if (/^[+-]/.test(s)) {
        const matrix = parse(s.slice(1), depth + 1);
        charge(matrix.length * matrix[0].length);
        return matrix.map((row) => row.map((v) => apply(0, v, s[0])));
      }
      if (s.startsWith('(') && s.endsWith(')')) return parse(s.slice(1, -1), depth + 1);
      if (s.startsWith('{')) return constant(s, charge);
      return leaf(s);
    }
    const l = parse(s.slice(0, cut), depth + 1),
      r = parse(s.slice(cut + 1), depth + 1);
    const h = Math.max(l.length, r.length),
      w = Math.max(l[0].length, r[0].length);
    charge(h * w);
    return Array.from({ length: h }, (_, i) =>
      Array.from({ length: w }, (_, j) => {
        const a = l[l.length === 1 ? 0 : i]?.[l[0].length === 1 ? 0 : j];
        const b = r[r.length === 1 ? 0 : i]?.[r[0].length === 1 ? 0 : j];
        if (a === undefined || b === undefined) return '#N/A';
        const v = apply(a, b, s[cut]);
        if (typeof v === 'string' && (characters += v.length) > 4000000) throw Error('#VALUE!');
        return v;
      }),
    );
  }
  return parse(source, 0);
}
