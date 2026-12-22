import { address, rangeOf, type Book, type Sheet } from '../model';
import { within } from './properties';
export function references(input: string, book: Book, s: Sheet) {
  const out: { sheet: Sheet; range: string }[] = [];
  if (!input.startsWith('=')) return out;
  for (const m of input
    .replace(/"(?:[^"]|"")*"/g, ' ')
    .matchAll(
      /(?<![\w.])(?:(?:'((?:[^']|'')+)'|([\w.]+))!)?(\$?[a-z]{1,3}\$?\d+(?::\$?[a-z]{1,3}\$?\d+)?|[a-z_][\w.]*)(?![\w.(])/gi,
    )) {
    const name = m[1]?.replaceAll("''", "'") ?? m[2],
      key = m[3].toUpperCase().replaceAll('$', ''),
      named = book.names[key];
    const sheet = named
      ? book.sheets.find((t) => t.id === named.sheet)
      : name
        ? book.sheets.find((t) => t.name.toLowerCase() === name.toLowerCase())
        : s;
    if (!sheet || (!named && !/\d$/.test(key))) continue;
    try {
      const range = named?.range ?? key;
      rangeOf(range);
      out.push({ sheet, range });
    } catch {
      /* unsupported reference */
    }
  }
  return out;
}
export function trace(mode: string, book: Book, s: Sheet, key: string) {
  if (mode !== 'Trace dependents') return references(s.cells[key]?.input ?? '', book, s);
  return book.sheets.flatMap((sheet) =>
    Object.entries(sheet.cells)
      .filter(([, c]) =>
        references(c.input, book, sheet).some((v) => v.sheet === s && within(key, v.range)),
      )
      .map(([range]) => ({ sheet, range })),
  );
}
export function destination(range: string) {
  const { s, e } = rangeOf(range);
  return address(e.r + 1, s.c);
}
export function suggestion(text: string, range: string) {
  const action = [
    ['average|mean', 'AVERAGE'],
    ['highest|maximum|largest|max', 'MAX'],
    ['lowest|minimum|smallest|min', 'MIN'],
    ['median', 'MEDIAN'],
    ['nonblank|nonempty', 'COUNTA'],
    ['count', 'COUNT'],
    ['total|sum|add', 'SUM'],
    ['multiply|product', 'PRODUCT'],
    ['standard deviation', 'STDEV'],
  ].find(([pattern]) => new RegExp(pattern, 'i').test(text));
  if (!action) return '';
  return (
    '=' +
    action[1] +
    '(' +
    (text.match(/\b[a-z]{1,3}\d+:[a-z]{1,3}\d+\b/i)?.[0]?.toUpperCase() ?? range) +
    ')'
  );
}
