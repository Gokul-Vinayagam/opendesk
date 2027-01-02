import Parser from 'fast-formula-parser';
const fail = (code = '#VALUE!'): never => {
  throw new Parser.FormulaError(code);
};
const normalize = (a: unknown) => (typeof a === 'string' ? a.toUpperCase() : a);
function vector(arg: unknown): unknown[] {
  if (!Array.isArray(arg)) return [arg];
  if (
    arg.some(Array.isArray) &&
    arg.length > 1 &&
    !arg.every((r) => Array.isArray(r) && r.length === 1)
  )
    fail();
  return arg.flat();
}
// Validate the order while materializing normalized keys. A wrong order must
// not silently pick a plausible price or rate from a different row.
function sortedLookup(target: unknown, list: unknown[], mode: number, ascending: boolean) {
  if (mode === 2 || (typeof target !== 'number' && typeof target !== 'string')) return fail();
  const keys = list.map((value) => {
    const key = normalize(value);
    return typeof key === 'number' || typeof key === 'string' ? key : fail();
  });
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (typeof key !== typeof target || (i && (ascending ? key < keys[i - 1] : key > keys[i - 1])))
      return fail();
  }
  let lo = 0,
    hi = keys.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (ascending ? keys[mid] < target : keys[mid] > target) lo = mid + 1;
    else hi = mid;
  }
  if (keys[lo] === target) return lo;
  if (!mode) return -1;
  const candidate = (mode === 1) === ascending ? lo : lo - 1;
  return candidate < keys.length ? candidate : -1;
}

export function locate(key: unknown, list: unknown[], mode: unknown = 0, search: unknown = 1) {
  if (![0, 1, -1, 2].includes(Number(mode)) || ![1, -1, 2, -2].includes(Number(search))) fail();
  const target = normalize(key);
  if (Math.abs(Number(search)) === 2)
    return sortedLookup(target, list, Number(mode), Number(search) === 2);
  let best = -1;
  for (let p = 0; p < list.length; p++) {
    const i = Number(search) === -1 ? list.length - 1 - p : p;
    const v = normalize(list[i]);
    if (Number(mode) === 2) {
      if (typeof v === 'string' && typeof target === 'string' && wildcard(v, target)) return i;
      continue;
    }
    if (v === target) return i;
    if (
      typeof v !== typeof target ||
      !(typeof target === 'string' || typeof target === 'number') ||
      v == null
    )
      continue;
    const previous = normalize(list[best]) as string | number;
    if (Number(mode) === -1 && v < target && (best === -1 || v > previous)) best = i;
    if (Number(mode) === 1 && v > target && (best === -1 || v < previous)) best = i;
  }
  return best;
}
function wildcard(s: string, pattern: string) {
  let p = 0,
    i = 0,
    star = -1,
    back = 0;
  while (i < s.length) {
    if (pattern[p] === '*') {
      star = p++;
      back = i;
    } else if (pattern[p] === '~' && p + 1 < pattern.length && pattern[p + 1] === s[i]) {
      p += 2;
      i++;
    } else if (
      pattern[p] === '?' ||
      (pattern[p] === s[i] && (pattern[p] !== '~' || p === pattern.length - 1))
    ) {
      p++;
      i++;
    } else if (star !== -1) {
      p = star + 1;
      i = ++back;
    } else return false;
  }
  while (pattern[p] === '*') p++;
  return p === pattern.length;
}
function split(after: boolean) {
  return (
    value: unknown,
    separator: unknown,
    n: unknown = 1,
    ignore: unknown = 0,
    end: unknown = 0,
    fallback?: unknown,
  ) => {
    const text = String(value),
      d = String(separator),
      k = Number(n);
    if (
      !Number.isInteger(k) ||
      !k ||
      !d ||
      ![0, 1].includes(Number(ignore)) ||
      ![0, 1].includes(Number(end))
    )
      fail();
    const re = new RegExp(d.replace(/[.*+?^$()|[\]\\]/g, '\\$&'), Number(ignore) ? 'giu' : 'gu');
    const indices = Array.from(text.matchAll(re), (m) => m.index);
    const idx = indices[k > 0 ? k - 1 : indices.length + k];
    if (idx === undefined) {
      if (Number(end) && Math.abs(k) === indices.length + 1) return after === k > 0 ? '' : text;
      return fallback ?? fail('#N/A');
    }
    return after ? text.slice(idx + d.length) : text.slice(0, idx);
  };
}
export const modern: Record<string, (...args: unknown[]) => unknown> = {
  XLOOKUP(key, range, returns, fallback, mode, search) {
    const list = vector(range),
      values = vector(returns);
    if (list.length !== values.length) fail();
    const i = locate(key, list, mode, search);
    return i < 0 ? (fallback ?? fail('#N/A')) : values[i] === '' ? 0 : values[i];
  },
  XMATCH(key, range, mode, search) {
    const i = locate(key, vector(range), mode, search);
    return i < 0 ? fail('#N/A') : i + 1;
  },
  TEXTBEFORE: split(false),
  TEXTAFTER: split(true),
  CONCAT(...args) {
    let result = '';
    for (const item of args.flat(2)) {
      result += item ?? '';
      if (result.length > 32767) fail();
    }
    return result;
  },
};
