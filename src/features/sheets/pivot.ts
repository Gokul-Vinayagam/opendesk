import {
  address,
  blankSheet,
  rangeOf,
  scalar,
  type Sheet,
  type Book,
  type Results,
  type Value,
} from './model';

export const metrics = [
  'sum',
  'count',
  'average',
  'min',
  'max',
  'median',
  'lower quartile',
  'upper quartile',
  '90th percentile',
  'range',
  'product',
  'distinct',
  'stdev',
  'variance',
] as const;
export interface PivotSpec {
  source: string;
  range: string;
  row: number;
  value: number;
  column?: number;
  metric: (typeof metrics)[number];
  totals: boolean;
  filtered: boolean;
  order: 'source' | 'label' | 'descending';
  share: 'value' | 'row' | 'column' | 'total';
}
export function checkSpec(spec: PivotSpec) {
  const { s, e } = rangeOf(spec.range);
  if (s.r === e.r) throw new Error('Select a header row and at least one data row.');
  for (const k of [spec.row, spec.value, ...(spec.column === undefined ? [] : [spec.column])])
    if (!Number.isInteger(k) || k < s.c || k > e.c)
      throw new Error('Pivot columns must belong to the selected range.');
  if (
    !metrics.includes(spec.metric) ||
    typeof spec.source !== 'string' ||
    typeof spec.totals !== 'boolean' ||
    typeof spec.filtered !== 'boolean' ||
    !['source', 'label', 'descending'].includes(spec.order) ||
    !['value', 'row', 'column', 'total'].includes(spec.share)
  )
    throw new Error('Invalid pivot settings.');
  if (spec.share !== 'value' && !['sum', 'count'].includes(spec.metric))
    throw new Error('Percentage views require sum or count.');
}
type Bucket = Value[];
function aggregate(values: Bucket, metric: PivotSpec['metric']): number | undefined {
  if (metric === 'count') return values.length;
  if (metric === 'distinct') return new Set(values.filter((v) => v !== '')).size;
  const nums = values.filter((v): v is number => typeof v === 'number');
  if (!nums.length) return;
  const sum = nums.reduce((a, b) => a + b, 0);
  const mean = sum / nums.length;
  switch (metric) {
    case 'sum':
      return sum;
    case 'average':
      return mean;
    case 'min':
      return Math.min(...nums);
    case 'max':
      return Math.max(...nums);
    case 'product': {
      const p = nums.reduce((a, b) => a * b, 1);
      return Number.isFinite(p) ? p : undefined;
    }
    case 'range':
      return Math.max(...nums) - Math.min(...nums);
    case 'lower quartile':
    case 'upper quartile':
    case '90th percentile': {
      nums.sort((a, b) => a - b);
      const p =
        (nums.length - 1) *
        (metric === 'lower quartile' ? 0.25 : metric === 'upper quartile' ? 0.75 : 0.9);
      const i = Math.floor(p);
      return nums[i] + (nums[Math.ceil(p)] - nums[i]) * (p - i);
    }
    case 'median': {
      nums.sort((a, b) => a - b);
      const n = Math.floor(nums.length / 2);
      return nums.length % 2 ? nums[n] : nums[n - 1] / 2 + nums[n] / 2;
    }
    case 'variance':
    case 'stdev': {
      if (nums.length < 2) return;
      const variance = nums.reduce((v, x) => v + (x - mean) ** 2, 0) / (nums.length - 1);
      return metric === 'variance' ? variance : Math.sqrt(variance);
    }
  }
}
// Literal labels stay text, including source values that look like formulas or numbers.
function literal(value: Value) {
  const text = String(value);
  if (text === '') return '(blank)';
  return typeof value === 'string' &&
    (text.startsWith('=') || text.startsWith("'") || scalar(text) !== text)
    ? "'" + text
    : text;
}
type Group = { all: Bucket; by: Map<Value, Bucket> };
function add<K>(map: Map<K, Bucket>, key: K, v: Value) {
  const bucket = map.get(key);
  if (bucket) bucket.push(v);
  else map.set(key, [v]);
}
export function summarize(source: Sheet, spec: PivotSpec, results: Results) {
  checkSpec(spec);
  const { s, e } = rangeOf(spec.range);
  const data = results[source.id];
  if (!data) throw new Error('Calculate the source first.');
  const rows = new Map<Value, Group>(),
    cols = new Map<Value, Bucket>(),
    all: Bucket = [];
  const filters = spec.filtered ? Object.entries(source.filters).filter(([, v]) => v) : [];
  const split = spec.column !== undefined;
  const totalColumn = spec.totals && split;
  for (let r = s.r + 1; r <= e.r; r++) {
    const read = (c: number) => data[address(r, c)] ?? '';
    const key = read(spec.row),
      column = split ? read(spec.column!) : spec.metric,
      v = read(spec.value);
    if (key === '' && v === '' && (!split || column === '')) continue;
    if (
      filters.some(
        ([c, f]) =>
          !String(read(Number(c)))
            .toLowerCase()
            .includes(f.toLowerCase()),
      )
    )
      continue;
    const group: Group = rows.get(key) ?? { all: [], by: new Map() };
    rows.set(key, group);
    group.all.push(v);
    add(group.by, column, v);
    add(cols, column, v);
    all.push(v);
    if (cols.size > 250 || (rows.size + 2) * (cols.size + 2) > 200000)
      throw new Error('Too many pivot groups. Filter the source or use fewer categories.');
  }
  if (!all.length) throw new Error('No matching data rows. Check the source and filters.');
  const result = blankSheet('Pivot');
  result.rows = Math.max(100, rows.size + 1 + Number(spec.totals));
  if (result.rows > 50000) throw new Error('Too many group rows. Narrow the source.');
  result.cols = Math.max(26, cols.size + 1 + Number(totalColumn));
  result.widths[0] = 180;
  result.freeze = 1;
  result.freezeCols = 1;
  const write = (r: number, c: number, input: string, total = false) => {
    if (input.length > 32767) throw new Error('Pivot label is too long.');
    const heading = r === 0 || total;
    result.cells[address(r, c)] = {
      input,
      style: {
        ...(heading
          ? {
              bold: true,
              background: r === 0 ? '#14553f' : '#dceee4',
              color: r === 0 ? '#ffffff' : '#14372c',
            }
          : {}),
        ...(spec.share !== 'value' && r && c ? { format: '0.00%' } : {}),
      },
    };
  };
  const value = (list: Bucket) => aggregate(list, spec.metric);
  const grand = value(all);
  const grouped = Array.from(rows, ([label, row]) => ({ label, row, n: value(row.all) }));
  const columns = Array.from(cols, ([label, list]) => ({ label, n: value(list) }));
  if (spec.order === 'label')
    grouped.sort((a, b) =>
      String(a.label).localeCompare(String(b.label), undefined, { numeric: true }),
    );
  if (spec.order === 'descending') grouped.sort((a, b) => (b.n ?? -Infinity) - (a.n ?? -Infinity));
  write(0, 0, literal(data[address(s.r, spec.row)] || 'Group'));
  columns.forEach(({ label }, i) => write(0, i + 1, literal(label)));
  if (totalColumn) write(0, columns.length + 1, 'Grand total');
  const number = (
    r: number,
    c: number,
    n: number | undefined,
    row: number | undefined,
    col: number | undefined,
    total: boolean,
  ) => {
    if (n === undefined) return;
    const denom =
      spec.share === 'total'
        ? grand
        : spec.share === 'row'
          ? row
          : spec.share === 'column'
            ? col
            : 1;
    if (!denom) return;
    const v = n / denom;
    if (!Number.isFinite(v)) throw new Error('Pivot numeric result is outside supported limits.');
    write(r, c, String(v), total);
  };
  grouped.forEach(({ label, row, n }, i) => {
    write(i + 1, 0, literal(label));
    columns.forEach((col, j) => {
      const list = row.by.get(col.label);
      if (list) number(i + 1, j + 1, split ? value(list) : n, n, col.n, false);
    });
    if (totalColumn) number(i + 1, columns.length + 1, n, n, grand, true);
  });
  if (spec.totals) {
    const r = grouped.length + 1;
    write(r, 0, 'Grand total', true);
    columns.forEach((c, i) => number(r, i + 1, c.n, grand, c.n, true));
    if (totalColumn) number(r, columns.length + 1, grand, grand, grand, true);
  }
  return result;
}
export function buildPivot(book: Book, spec: PivotSpec, results: Results, id?: string) {
  const source = book.sheets.find((s) => s.id === spec.source);
  if (!source)
    throw new Error('Pivot source missing. Restore the worksheet or detach the summary.');
  if (source.pivot) throw new Error('Detach this summary before using it as a pivot source.');
  const target = book.sheets.find((s) => s.id === id);
  if (id && !target?.pivot) throw new Error('The pivot is no longer linked.');
  const output = summarize(source, spec, results);
  let number = book.sheets.length + 1;
  while (book.sheets.some((s) => s.name.toLowerCase() === 'pivot ' + number)) number++;
  output.name = target?.name ?? 'Pivot ' + number;
  output.id = target?.id ?? output.id;
  output.pivot = spec;
  output.charts = target?.charts ?? [];
  output.protected = true;
  const next = {
    ...book,
    sheets: target ? book.sheets.map((s) => (s.id === id ? output : s)) : [...book.sheets, output],
  };
  if (
    next.sheets.length > 100 ||
    next.sheets.reduce((n, s) => n + Object.keys(s.cells).length, 0) > 200000 ||
    JSON.stringify(next).length > 30000000
  )
    throw new Error(
      'This pivot would exceed workbook limits. Reduce the source or number of groups.',
    );
  return output;
}
