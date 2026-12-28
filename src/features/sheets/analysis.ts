import { summarize, type PivotSpec } from './pivot';
import { address, rangeOf, type Sheet, type Results, type Value } from './model';
export function pivot(
  source: Sheet,
  range: string,
  rowColumn: number,
  valueColumn: number,
  aggregation: string,
  results: Results,
) {
  return summarize(
    source,
    {
      source: source.id,
      range,
      row: rowColumn,
      value: valueColumn,
      metric: aggregation as PivotSpec['metric'],
      order: 'source',
      filtered: false,
      share: 'value',
      totals: false,
    },
    results,
  );
}
export function visibleRows(sheet: Sheet, results: Results) {
  const hidden = sheet.groups?.filter((g) => g.hidden).map((g) => rangeOf(g.range)) ?? [];
  const filters = Object.entries(sheet.filters).filter(([, v]) => v);
  return Array.from({ length: sheet.rows }, (_, r) => r).filter(
    (r) =>
      !hidden.some(({ s, e }) => r >= s.r && r <= e.r) &&
      (r === 0 ||
        filters.every(([c, v]) =>
          String(results[sheet.id]?.[address(r, Number(c))] ?? '')
            .toLowerCase()
            .includes(v.toLowerCase()),
        )),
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
