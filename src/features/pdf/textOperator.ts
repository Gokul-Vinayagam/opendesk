import { pdfLiteral } from './pdfLiteral';
// Recognize complete, isolated PDF string-drawing operators. Nonzero TJ
// adjustments affect positioning and cannot be flattened safely.
export type Adjustment = { at: number; value: string };
export function textOperator(
  line: string,
  offsets?: Adjustment[],
  twoByte?: (bytes: number[]) => string,
): string | undefined {
  const array = line.startsWith('[') && /\]\s*TJ$/.test(line);
  const nextLine = line.endsWith("'");
  if (!array && !/[)>]\s*(?:Tj|')$/.test(line)) return;
  const source = line
    .slice(array ? 1 : 0, array ? line.lastIndexOf(']') : nextLine ? -1 : -2)
    .trim();
  const token = /<[a-f\d \t\r\n\f]*>|[+-]?(?:\d+(?:\.\d*)?|\.\d+)/iy;
  let i = 0,
    parts = 0;
  const bytes: number[] = [];
  while (i < source.length) {
    if (/\s/.test(source[i])) {
      i++;
      continue;
    }
    if (source[i] === '(') {
      const literal = pdfLiteral(source, i);
      if (
        !literal ||
        (twoByte && literal.bytes.length % 2 !== 0) ||
        ++parts > 5000 ||
        bytes.length + literal.bytes.length > 32767 ||
        (!array && parts > 1)
      )
        return;
      for (const byte of literal.bytes) bytes.push(byte);
      i = literal.end;
      continue;
    }
    token.lastIndex = i;
    const value = token.exec(source)?.[0];
    if (!value) return;
    i = token.lastIndex;
    if (value.startsWith('<')) {
      const digits = value.slice(1, -1).replace(/\s/g, '');
      if (twoByte && Math.ceil(digits.length / 2) % 2 !== 0) throw Error('Partial glyph');
      if (digits.length > 65534) return;
      const padded = digits.length % 2 ? digits + '0' : digits;
      for (let j = 0; j < padded.length; j += 2) bytes.push(parseInt(padded.slice(j, j + 2), 16));
    } else if (array) {
      if (!Number.isFinite(Number(value)) || value.length > 24) return;
      if (Number(value) !== 0) {
        if (!offsets || offsets.length >= 5000) return;
        offsets.push({ at: twoByte ? bytes.length / 2 : bytes.length, value });
      }
      continue;
    } else return;
    if (++parts > 5000 || bytes.length > 32767 || (!array && parts > 1)) return;
  }
  if (!parts || bytes.some((x) => x > 255)) return;
  if (twoByte) return twoByte(bytes);
  return new TextDecoder('windows-1252').decode(new Uint8Array(bytes));
}

// Shift each boundary by the cumulative length change to its left.
// Keep adjustments next to corresponding spaces if the same word structure survives.
function wordBoundaries(find: string, text: string) {
  const spaces = (s: string) => Array.from(s.matchAll(/ +/g));
  const from = spaces(find),
    to = spaces(text);
  const map = new Map<number, number>();
  // Interior adjustments between identical neighboring glyphs remain anchored.
  for (
    let i = 1;
    i < Math.min(find.length, text.length) && find[i - 1] === text[i - 1] && find[i] === text[i];
    i++
  )
    map.set(i, i);
  for (
    let i = 1;
    i < Math.min(find.length, text.length) &&
    find.at(-i) === text.at(-i) &&
    find.at(-i - 1) === text.at(-i - 1);
    i++
  ) {
    if (map.has(find.length - i)) break;
    map.set(find.length - i, text.length - i);
  }
  if (
    from.length === to.length &&
    find.startsWith(' ') === text.startsWith(' ') &&
    find.endsWith(' ') === text.endsWith(' ')
  ) {
    from.forEach((span, i) => {
      map.set(span.index, to[i].index);
      map.set(span.index + span[0].length, to[i].index + to[i][0].length);
    });
  }
  return map;
}
export function moveSpacing(
  offsets: Adjustment[],
  before: string,
  find: string,
  text: string,
  selected?: number,
) {
  if (!find || !offsets.length || find.length === text.length) return offsets;
  const words = wordBoundaries(find, text);
  let next = selected ?? before.indexOf(find),
    shift = 0;
  const out: Adjustment[] = [];
  for (const { at, value } of offsets) {
    while (next >= 0 && next + find.length <= at) {
      shift += text.length - find.length;
      next = selected === undefined ? before.indexOf(find, next + find.length) : -1;
    }
    if (next >= 0 && next < at) {
      const position = words.get(at - next);
      if (position === undefined) return;
      out.push({ at: next + position + shift, value });
      continue;
    }
    out.push({ at: at + shift, value });
  }
  // A repeated prefix and suffix can overlap when a replacement is shorter.
  // Reject crossing boundaries before slicing the replacement into PDF runs.
  if (out.some((point, i) => i > 0 && point.at < out[i - 1].at)) return;
  return out;
}

export function encodeRun(after: string, shifted: Adjustment[], encode: (s: string) => string) {
  if (!shifted.length) return encode(after) + ' Tj';
  const chunks: string[] = [];
  let cursor = 0;
  for (const { at, value } of shifted) {
    if (cursor < at) chunks.push(encode(after.slice(cursor, at)));
    chunks.push(value);
    cursor = at;
  }
  if (cursor < after.length) chunks.push(encode(after.slice(cursor)));
  return '[' + chunks.join(' ') + '] TJ';
}
