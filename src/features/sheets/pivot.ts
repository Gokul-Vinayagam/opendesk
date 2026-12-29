import { compileFilters } from './reportFilter';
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

export { metrics, checkSpec, type PivotSpec } from './pivotMetrics';
import { checkSpec, aggregate, groupKey, type PivotSpec, type Bucket } from './pivotMetrics';
// Literal labels stay text, including source values that look like formulas or numbers.
function literal(value: Value) {
  const text = String(value);
  if (text === '') return '(blank)';
  return typeof value === 'string' &&
    (text.startsWith('=') || text.startsWith("'") || scalar(text) !== text)
    ? "'" + text
    : text;
}
type Group = { all: Bucket; by: Map<Value, Bucket>; children?: Map<Value, Group> };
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
  let childCount = 0;
  const tests = compileFilters(spec.where, s.c, e.c);
  const filters = spec.filtered ? Object.entries(source.filters).filter(([, v]) => v) : [];
  const split = spec.column !== undefined;
  const totalColumn = spec.totals && split;
  for (let r = s.r + 1; r <= e.r; r++) {
    const read = (c: number) => data[address(r, c)] ?? '';
    if (!tests.every((test) => test(read))) continue;
    const key = groupKey(read(spec.row), spec.groupBy),
      column = split ? groupKey(read(spec.column!), spec.columnGroup) : spec.metric,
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
    let parent = group;
    for (const col of spec.detail === undefined ? [] : [spec.detail, ...(spec.levels ?? [])]) {
      parent.children ??= new Map();
      const key = groupKey(read(col), col === spec.detail ? spec.detailGroup : undefined);
      let child = parent.children.get(key);
      if (!child) {
        child = { all: [], by: new Map() };
        parent.children.set(key, child);
        childCount++;
      }
      child.all.push(v);
      add(child.by, column, v);
      parent = child;
    }
    add(cols, column, v);
    all.push(v);
    if (cols.size > 250 || (rows.size + childCount + 2) * (cols.size + 2) > 200000)
      throw new Error('Too many pivot groups. Filter the source or use fewer categories.');
  }
  if (!all.length) throw new Error('No matching data rows. Check the source and filters.');
  const result = blankSheet('Pivot');
  result.rows = Math.max(100, rows.size + childCount + 1 + Number(spec.totals));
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
  if (spec.order === 'descending' || spec.top)
    grouped.sort((a, b) => (b.n ?? -Infinity) - (a.n ?? -Infinity));
  if (spec.top && spec.top < grouped.length) {
    const other: Group = { all: [], by: new Map() };
    for (const { row } of grouped.splice(spec.top)) {
      for (const n of row.all) other.all.push(n);
      for (const [label, bucket] of row.by) for (const n of bucket) add(other.by, label, n);
    }
    grouped.push({
      label: 'Other groups (' + (rows.size - spec.top) + ')',
      row: other,
      n: value(other.all),
    });
  }
  const header = data[address(s.r, spec.row)] || 'Group';
  write(
    0,
    0,
    literal(
      spec.detail === undefined
        ? header
        : [
            header,
            ...[spec.detail, ...(spec.levels ?? [])].map(
              (c) => data[address(s.r, c)] || 'Subgroup',
            ),
          ].join(' / '),
    ),
  );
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
  let index = 0;
  function writeGroup(label: Value, row: Group, n: number | undefined, subtotal = false) {
    const i = index++;
    write(i + 1, 0, literal(label), subtotal);
    columns.forEach((col, j) => {
      const list = row.by.get(col.label);
      if (list) number(i + 1, j + 1, split ? value(list) : n, n, col.n, subtotal);
    });
    if (totalColumn) number(i + 1, columns.length + 1, n, n, grand, true);
  }
  function emit(label: Value, row: Group, n: number | undefined, level = 0) {
    writeGroup(label, row, n, !!row.children);
    if (!row.children) return;
    const branches = Array.from(row.children, ([label, row]) => ({
      label,
      row,
      n: value(row.all),
    }));
    if (spec.order === 'label')
      branches.sort((a, b) =>
        String(a.label).localeCompare(String(b.label), undefined, { numeric: true }),
      );
    if (spec.order === 'descending')
      branches.sort((a, b) => (b.n ?? -Infinity) - (a.n ?? -Infinity));
    for (const child of branches)
      emit(
        '    '.repeat(level + 1) + '↳ ' + (child.label === '' ? '(blank)' : String(child.label)),
        child.row,
        child.n,
        level + 1,
      );
  }
  for (const { label, row, n } of grouped) emit(label, row, n);
  if (spec.totals) {
    const r = index + 1;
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
