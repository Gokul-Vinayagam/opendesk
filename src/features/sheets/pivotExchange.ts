import type { PivotSpec } from './pivotMetrics';
import type { Results, Sheet } from './model';
const codes: Partial<Record<PivotSpec['metric'], string>> = {
  sum: 'sum',
  count: 'count',
  average: 'average',
  min: 'min',
  max: 'max',
  product: 'product',
  stdev: 'stdDev',
  variance: 'var',
  'population variance': 'varP',
  'population stdev': 'stdDevP',
  'numeric count': 'countNums',
};
export const subtotalCode = (metric: PivotSpec['metric']) => codes[metric];
export function readMetric(code: string | null) {
  return (Object.keys(codes) as PivotSpec['metric'][]).find((metric) => codes[metric] === code);
}
export function reportName(n: number, order: PivotSpec['order']) {
  return (
    'OpenDeskPivot' + n + (order === 'source' ? '' : order === 'label' ? 'Label' : 'Descending')
  );
}
export function reportOrder(n: number, name: string | null) {
  return (['source', 'label', 'descending'] as const).find(
    (order) => reportName(n, order) === name,
  );
}
// The record indexes still reference source order. Only the field items use display order.
export function labelItems(labels: Map<string, number>, sheet: Sheet, results: Results) {
  const used = new Set<number>();
  const order: string[] = [];
  for (let i = 0; i < labels.size; i++) {
    const label = String(results[sheet.id]['A' + (i + 2)]);
    const idx = labels.get(label);
    if (idx === undefined || used.has(idx))
      throw Error('Cannot match pivot row labels. Review the summary.');
    used.add(idx);
    order.push('<item x="' + idx + '"/>');
  }
  return order.join('');
}
