import { blankSheet, address, rangeOf, type Sheet, type Results, type Value } from './model';
export function pivot(
  source: Sheet,
  range: string,
  rowColumn: number,
  valueColumn: number,
  aggregation: string,
  results: Results,
) {
  const { s, e } = rangeOf(range);
  if (rowColumn < s.c || valueColumn < s.c || rowColumn > e.c || valueColumn > e.c)
    throw new Error('Pivot columns must belong to the selected range.');
  const groups = new Map<string, number[]>();
  for (let r = s.r + 1; r <= e.r; r++) {
    const label = String(results[source.id]?.[address(r, rowColumn)] ?? ''),
      value = results[source.id]?.[address(r, valueColumn)];
    const values = groups.get(label) ?? [];
    if (typeof value === 'number') values.push(value);
    else if (aggregation === 'count') values.push(1);
    groups.set(label, values);
  }
  const sheet = blankSheet('Pivot');
  sheet.cells.A1 = { input: 'Group', style: { bold: true } };
  sheet.cells.B1 = { input: aggregation, style: { bold: true } };
  [...groups].forEach(([label, values], i) => {
    let n = values.reduce((a, b) => a + b, 0);
    if (aggregation === 'count') n = values.length;
    if (aggregation === 'average') n = values.length ? n / values.length : 0;
    if (aggregation === 'min') n = values.length ? Math.min(...values) : 0;
    if (aggregation === 'max') n = values.length ? Math.max(...values) : 0;
    sheet.cells[address(i + 1, 0)] = { input: label };
    sheet.cells[address(i + 1, 1)] = { input: String(n) };
  });
  sheet.rows = Math.max(100, groups.size + 1);
  return sheet;
}
export function visibleRows(sheet: Sheet, results: Results) {
  const filters = Object.entries(sheet.filters).filter(([, v]) => v);
  return Array.from({ length: sheet.rows }, (_, r) => r).filter(
    (r) =>
      r === 0 ||
      filters.every(([c, v]) =>
        String(results[sheet.id]?.[address(r, Number(c))] ?? '')
          .toLowerCase()
          .includes(v.toLowerCase()),
      ),
  );
}
export function conditionColor(sheet: Sheet, ref: string, value: Value) {
  const p = rangeOf(ref).s;
  for (const rule of sheet.conditions) {
    const { s, e } = rangeOf(rule.range);
    if (p.r < s.r || p.r > e.r || p.c < s.c || p.c > e.c) continue;
    const match =
      rule.operator === 'equal'
        ? String(value) === rule.value
        : rule.operator === 'greater'
          ? Number(value) > Number(rule.value)
          : Number(value) < Number(rule.value);
    if (match) return rule.color;
  }
}
