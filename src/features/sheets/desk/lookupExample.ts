import { address, rangeOf } from '../model';
export function lookupExample(
  ref: string,
  query: string,
  horizontal: boolean,
  last: boolean,
  order: 0 | 2 | -2 = 0,
  mode: 0 | 1 | -1 = 0,
) {
  const { s, e } = rangeOf(ref);
  if (!query || (horizontal ? s.r === e.r : s.c === e.c)) return '';
  const keys = address(s.r, s.c) + ':' + address(horizontal ? s.r : e.r, horizontal ? e.c : s.c);
  const values =
    address(horizontal ? s.r + 1 : s.r, horizontal ? s.c : s.c + 1) + ':' + address(e.r, e.c);
  const value =
    /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(query) && String(Number(query)) === query
      ? query
      : '"' + query.replaceAll('"', '""') + '"';
  return (
    '=XLOOKUP(' +
    value +
    ',' +
    keys +
    ',' +
    values +
    ',"No match",' +
    mode +
    ',' +
    (order || (last ? '-1' : '1')) +
    ')'
  );
}
