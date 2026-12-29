import type { Value } from './model';
type Read = (source: string) => Value[][];
const invalid = (): never => {
  throw Error('#VALUE!');
};
// Split only at top-level operators. Quoted sheet names and literal strings can contain them.
function pieces(s: string, op: string) {
  const out: string[] = [];
  let depth = 0,
    start = 0,
    quote = '';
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
    else if (c === '(') depth++;
    else if (c === ')') {
      if (--depth < 0) invalid();
    } else if (!depth && c === op) {
      out.push(s.slice(start, i));
      start = i + 1;
    }
  }
  if (quote || depth) invalid();
  return [...out, s.slice(start)];
}
export function includeMask(
  expression: string,
  read: Read,
  height: number,
  width = 1,
  orient?: (v: boolean) => void,
) {
  let nodes = 0;
  function parse(raw: string, depth: number): boolean[] {
    const s = raw.trim();
    if (!s || ++nodes > 64 || depth > 20) return invalid();
    for (const op of ['+', '*']) {
      const terms = pieces(s, op);
      if (terms.length === 1) continue;
      const out = parse(terms[0], depth + 1);
      for (const term of terms.slice(1)) {
        const mask = parse(term, depth + 1);
        for (let i = 0; i < out.length; i++)
          out[i] = op === '+' ? out[i] || mask[i] : out[i] && mask[i];
      }
      return out;
    }
    if (s.startsWith('(') && s.endsWith(')')) return parse(s.slice(1, -1), depth + 1);
    const rule = s.match(
      /^(.+?)\s*(>=|<=|<>|=|>|<)\s*(-?\d+(?:\.\d+)?|"(?:[^"]|"")*"|true|false|\$?[a-z]{1,3}\$?\d+)$/i,
    );
    const data = read((rule?.[1] ?? s).trim());
    const horizontal = data.length === 1 && data[0].length === width && (width > 1 || height > 1);
    orient?.(horizontal);
    const values = horizontal ? data[0].map((v) => [v]) : data;
    if (!horizontal && (values.length !== height || values[0].length !== 1)) return invalid();
    if (!rule)
      return values.map(([v]) =>
        typeof v === 'boolean' || typeof v === 'number' ? Boolean(v) : v === '' ? false : invalid(),
      );
    const [, , op, literal] = rule;
    const rhs = literal.startsWith('"')
      ? literal.slice(1, -1).replaceAll('""', '"')
      : /^(true|false)$/i.test(literal)
        ? literal.toLowerCase() === 'true'
        : Number.isFinite(Number(literal))
          ? Number(literal)
          : read(literal)[0][0];
    const b = typeof rhs === 'string' ? rhs.toLowerCase() : Number(rhs);
    return values.map(([v]) => {
      const a = typeof b === 'string' ? String(v).toLowerCase() : Number(v);
      switch (op) {
        case '=':
          return a === b;
        case '<>':
          return a !== b;
        case '<':
          return a < b;
        case '>':
          return a > b;
        case '>=':
          return a >= b;
        default:
          return a <= b;
      }
    });
  }
  return parse(expression, 0);
}
