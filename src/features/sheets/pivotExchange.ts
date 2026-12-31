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

export class PivotAxis {
  labels = new Map<string, number>();
  private numbers?: boolean;
  private seen = new Set<string>();
  constructor(
    readonly field: number,
    readonly column = false,
  ) {}
  index(v: unknown) {
    const numeric = typeof v === 'number' && Number.isFinite(v);
    if (
      (!numeric && (typeof v !== 'string' || !v.trim())) ||
      (this.numbers !== undefined && numeric !== this.numbers)
    )
      throw Error('Use either nonempty text or numbers consistently within each pivot axis.');
    this.numbers = numeric;
    return this.register(String(v));
  }
  private register(v: string) {
    if (!this.labels.has(v)) {
      if (this.seen.has(v.toLowerCase()))
        throw Error('Combine labels differing only in capitalization.');
      this.seen.add(v.toLowerCase());
      this.labels.set(v, this.labels.size);
    }
    return '<x v="' + this.labels.get(v) + '"/>';
  }
  cache(xml: (s: string | number) => string) {
    if (this.numbers) {
      const values = Array.from(this.labels.keys(), Number);
      return (
        '<sharedItems containsSemiMixedTypes="0" containsString="0" containsNumber="1" containsInteger="' +
        Number(values.every(Number.isInteger)) +
        '" minValue="' +
        Math.min(...values) +
        '" maxValue="' +
        Math.max(...values) +
        '" count="' +
        values.length +
        '">' +
        values.map(xml).join('') +
        '</sharedItems>'
      );
    }
    return (
      '<sharedItems count="' +
      this.labels.size +
      '">' +
      [...this.labels.keys()].map(xml).join('') +
      '</sharedItems>'
    );
  }
  fieldXml(sheet: Sheet, results: Results) {
    const items = this.column
      ? [...this.labels.values()].map((i) => '<item x="' + i + '"/>').join('')
      : labelItems(this.labels, sheet, results);
    return (
      '<pivotField axis="' +
      (this.column ? 'axisCol' : 'axisRow') +
      '" showAll="0"><items count="' +
      (this.labels.size + 1) +
      '">' +
      items +
      '<item t="default"/></items></pivotField>'
    );
  }
  axisXml(totals: boolean) {
    const tag = this.column ? 'col' : 'row';
    const items = Array.from(this.labels.values(), (i) => '<i><x v="' + i + '"/></i>').join('');
    return (
      '<' +
      tag +
      'Fields count="1"><field x="' +
      this.field +
      '"/></' +
      tag +
      'Fields><' +
      tag +
      'Items count="' +
      (this.labels.size + Number(totals)) +
      '">' +
      items +
      (totals ? '<i t="grand"><x/></i>' : '') +
      '</' +
      tag +
      'Items>'
    );
  }
}

const modes = {
  value: 'normal',
  row: 'percentOfRow',
  column: 'percentOfCol',
  total: 'percentOfTotal',
};
// Calc needs an explicit base reference even for whole-axis percentages.
export function shareAttributes(mode: PivotSpec['share'], base: number) {
  return mode === 'value'
    ? ''
    : ' baseField="' + base + '" baseItem="0" showDataAs="' + modes[mode] + '" numFmtId="10"';
}
export function readShare(mode: string | null) {
  const share = (Object.keys(modes) as PivotSpec['share'][]).find(
    (key) => modes[key] === (mode || 'normal'),
  );
  if (!share) throw Error('Unsupported pivot display.');
  return share;
}
