import {
  position,
  rangeOf,
  addresses,
  address,
  extent,
  blankSheet,
  uniqueSheetName,
  scalar,
  type Book,
  type Sheet,
  type Results,
  type Value,
} from '../model';
import { changeCells, pasteCells, setCells } from '../operations';
export function profile(values: Value[]) {
  const used = values.filter((v) => v !== '' && v !== undefined);
  const nums = used
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
    .sort((a, b) => a - b);
  const sum = nums.reduce((a, b) => a + b, 0),
    n = nums.length;
  const duplicates = used.length - new Set(used).size;
  return {
    Count: used.length,
    Sum: sum,
    Average: n ? sum / n : 0,
    Minimum: nums[0] ?? 0,
    Maximum: nums.at(-1) ?? 0,
    Median: n ? (nums[n >> 1] + nums[(n - 1) >> 1]) / 2 : 0,
    Numbers: n,
    Duplicates: duplicates,
    Blanks: values.length - used.length,
  };
}
export function table(s: Sheet, range: string, color = '#12684f') {
  const top = rangeOf(range).s.r,
    keys = addresses(range);
  const cells = { ...s.cells };
  for (const k of keys) {
    const i = position(k).r - top;
    cells[k] = {
      ...cells[k],
      input: cells[k]?.input ?? '',
      style: {
        ...cells[k]?.style,
        bold: !i || cells[k]?.style?.bold,
        color: i ? '#182c35' : '#ffffff',
        background: i ? (i % 2 ? '#ffffff' : '#edf4f5') : color,
        border: true,
      },
    };
  }
  return { ...s, cells };
}
export function duplicateCells(s: Sheet, range: string, results: Results, remove = false) {
  const by = new Map<Value, string[]>();
  for (const k of addresses(range)) {
    const v = results[s.id]?.[k];
    if (v === undefined || v === '') continue;
    if (!by.has(v)) by.set(v, []);
    by.get(v)!.push(k);
  }
  const repeated = [...by.values()].filter((a) => a.length > 1);
  if (!repeated.length) throw Error('No repeated values found in the selection.');
  if (remove)
    return setCells(s, Object.fromEntries(repeated.flatMap((a) => a.slice(1).map((k) => [k, '']))));
  return changeCells(s, repeated.flat(), (c) => ({
    ...c,
    style: { ...c.style, background: '#ffe4bc', color: '#7f3012' },
  }));
}
export function literal(x: string) {
  return /^[=']/.test(x) ? "'" + x : x;
}
export function separate(s: Sheet, range: string, delimiter: string) {
  if (!delimiter) throw Error('Choose a separator.');
  const { s: start, e } = rangeOf(range);
  if (start.c !== e.c) throw Error('Select a single column first.');
  const map: Record<string, string> = {};
  for (const key of addresses(range)) {
    const input = s.cells[key]?.input ?? '';
    if (input.startsWith('=')) throw Error('Split plain text cells only.');
    const parts = input.split(delimiter);
    if (parts.length > 1000 - start.c) throw Error('Too many columns.');
    parts.forEach((value, i) => {
      const k = address(position(key).r, start.c + i);
      if (i && (s.cells[k]?.input || s.cells[k]?.picture))
        throw Error('Move existing data from ' + k + ' before splitting.');
      map[k] = literal(value.trim());
    });
  }
  return setCells(s, map);
}
export function convert(s: Sheet, range: string, mode: string, results: Results) {
  const changes: Record<string, string> = {};
  for (const key of addresses(range)) {
    const v = s.cells[key]?.input;
    if (!v) continue;
    if (mode === 'Values only') {
      const result = results[s.id]?.[key];
      if (result === undefined) throw Error('Wait for calculation.');
      changes[key] = typeof result === 'string' ? "'" + result : String(result);
      continue;
    }
    if (v.startsWith('=')) continue;
    const raw = v.replace(/^'/, '');
    if (mode === 'To number') {
      const n = scalar(raw.replaceAll(',', ''));
      if (typeof n !== 'number' || !Number.isFinite(n))
        throw Error('Cannot convert ' + key + ' to a number.');
      changes[key] = String(n);
    } else if (mode === 'To text') changes[key] = "'" + raw;
    else
      changes[key] =
        mode === 'Trim spaces'
          ? literal(v.trim().replace(/ +/g, ' '))
          : mode === 'Uppercase'
            ? v.toUpperCase()
            : v.toLowerCase();
  }
  return setCells(s, changes);
}
export function invoice(b: Book) {
  const sheet = pasteCells(blankSheet(uniqueSheetName(b, 'Invoice ')), 'A1', [
    ['Invoice', 'Qty', 'Unit price', 'Amount'],
    ...Array.from({ length: 10 }, (_, i) => ['', '', '', '=B' + (i + 2) + '*C' + (i + 2)]),
    ['Subtotal', '', '', '=SUM(D2:D11)'],
    ['Tax rate', '0.18', '', '=D12*B13'],
    ['Total', '', '', '=D12+D13'],
  ]);
  sheet.widths[0] = 230;
  sheet.cells.B13.style = { format: '0%' };
  return changeCells(table(sheet, 'A1:D14'), addresses('D2:D14'), (c) => ({
    ...c,
    style: { ...c.style, format: '#,##0.00' },
  }));
}
export function extract(s: Sheet, range: string, results: Results) {
  const { s: start, e } = rangeOf(range);
  addresses(range);
  return Array.from({ length: e.r - start.r + 1 }, (_, i) =>
    Array.from({ length: e.c - start.c + 1 }, (_, j) => {
      const val = results[s.id]?.[address(start.r + i, start.c + j)] ?? '';
      return typeof val === 'string' ? "'" + val : String(val);
    }),
  );
}
export function combination(
  b: Book,
  s: Sheet,
  range: string,
  results: Results,
  mode: string,
  pick: string,
) {
  const make = (rows: string[][], prefix: string) =>
    pasteCells(blankSheet(uniqueSheetName(b, prefix)), 'A1', rows);
  if (mode === 'Split sheets') {
    const [header, ...rest] = extract(s, range, results);
    const groups = new Map<string, string[][]>();
    for (const row of rest) {
      if (!groups.has(row[0])) groups.set(row[0], [header]);
      groups.get(row[0])!.push(row);
    }
    if (!groups.size || groups.size + b.sheets.length > 100)
      throw Error(
        'Select a header and rows with up to ' + (100 - b.sheets.length) + ' distinct groups.',
      );
    return [...groups.values()].map((rows, i) => make(rows, 'Group ' + (i + 1) + ' · '));
  }
  const other = b.sheets.find((a) => a.id === pick);
  if (!other || s === other) throw Error('Choose another worksheet.');
  if (mode === 'Consolidate') {
    const rows = extract(s, range, results),
      more = extract(other, range, results);
    return [
      make(
        rows.map((row, i) =>
          row.map((v, j) => {
            const x = scalar(v),
              y = scalar(more[i][j]);
            return typeof x === 'number' || typeof y === 'number'
              ? String((typeof x === 'number' ? x : 0) + (typeof y === 'number' ? y : 0))
              : v;
          }),
        ),
        'Summary ',
      ),
    ];
  }
  function used(a: Sheet) {
    const p = extent(a);
    return extract(a, 'A1:' + address(p.r, p.c), results);
  }
  return [make([...used(s), ...used(other)], 'Merged ')];
}
