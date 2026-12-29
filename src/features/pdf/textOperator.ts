// Recognize complete, isolated PDF string-drawing operators. Nonzero TJ
// adjustments affect positioning and cannot be flattened safely.
export type Adjustment = { at: number; value: string };
export function textOperator(line: string, offsets?: Adjustment[]): string | undefined {
  const array = line.startsWith('[') && /\]\s+TJ$/.test(line);
  if (!array && !/\s+Tj$/.test(line)) return;
  const source = line.slice(array ? 1 : 0, array ? line.lastIndexOf(']') : -2).trim();
  const token =
    /<[a-f\d \t\r\n\f]*>|\((?:[^()\\]|\\(?:[()\\]|[0-7]{1,3}))*\)|[+-]?(?:\d+(?:\.\d*)?|\.\d+)/iy;
  let i = 0,
    parts = 0;
  const bytes: number[] = [];
  while (i < source.length) {
    if (/\s/.test(source[i])) {
      i++;
      continue;
    }
    token.lastIndex = i;
    const value = token.exec(source)?.[0];
    if (!value) return;
    i = token.lastIndex;
    if (value.startsWith('<')) {
      const digits = value.slice(1, -1).replace(/\s/g, '');
      if (digits.length > 65534) return;
      const padded = digits.length % 2 ? digits + '0' : digits;
      for (let j = 0; j < padded.length; j += 2) bytes.push(parseInt(padded.slice(j, j + 2), 16));
    } else if (value.startsWith('(')) {
      const text = value
        .slice(1, -1)
        .replace(/\\([()\\]|[0-7]{1,3})/g, (_, escape: string) =>
          /^[0-7]/.test(escape) ? String.fromCharCode(parseInt(escape, 8)) : escape,
        );
      for (const char of text) bytes.push(char.charCodeAt(0));
    } else if (array) {
      if (!Number.isFinite(Number(value)) || value.length > 24) return;
      if (Number(value) !== 0) {
        if (!offsets || offsets.length >= 5000) return;
        offsets.push({ at: bytes.length, value });
      }
      continue;
    } else return;
    if (++parts > 5000 || bytes.length > 32767 || (!array && parts > 1)) return;
  }
  if (!parts || bytes.some((x) => x > 255)) return;
  return new TextDecoder('windows-1252').decode(new Uint8Array(bytes));
}

// Shift each boundary by the cumulative length change to its left.
// Keep adjustments next to corresponding spaces if the same word structure survives.
function wordBoundaries(find: string, text: string) {
  const spaces = (s: string) => Array.from(s.matchAll(/ +/g));
  const from = spaces(find),
    to = spaces(text);
  const map = new Map<number, number>();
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
export function moveSpacing(offsets: Adjustment[], before: string, find: string, text: string) {
  if (!find || !offsets.length || find.length === text.length) return offsets;
  const words = wordBoundaries(find, text);
  let next = before.indexOf(find),
    shift = 0;
  const out: Adjustment[] = [];
  for (const { at, value } of offsets) {
    while (next >= 0 && next + find.length <= at) {
      shift += text.length - find.length;
      next = before.indexOf(find, next + find.length);
    }
    if (next >= 0 && next < at) {
      const position = words.get(at - next);
      if (position === undefined) return;
      out.push({ at: next + position + shift, value });
      continue;
    }
    out.push({ at: at + shift, value });
  }
  return out;
}
