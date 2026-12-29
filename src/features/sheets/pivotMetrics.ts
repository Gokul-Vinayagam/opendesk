import { compileFilters, type Rule } from './reportFilter';
import { rangeOf, type Value } from './model';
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
  '95th percentile',
  'interquartile range',
  'median absolute deviation',
  'range',
  'product',
  'distinct',
  'stdev',
  'variance',
  'population variance',
  'population stdev',
  'numeric count',
  'first number',
  'last number',
  'zero count',
  'unique count',
  'blank count',
  'nonblank count',
  'positive count',
  'negative count',
  'geometric mean',
  'harmonic mean',
  'root mean square',
  'mode',
  'mean absolute deviation',
] as const;
export interface PivotSpec {
  source: string;
  range: string;
  row: number;
  detail?: number;
  levels?: number[];
  value: number;
  column?: number;
  where?: Rule[];
  top?: number;
  groupBy?: 'value' | 'year' | 'quarter' | 'month' | 'week' | 'weekday' | 'half-year';
  detailGroup?: PivotSpec['groupBy'];
  columnGroup?: PivotSpec['groupBy'];
  metric: (typeof metrics)[number];
  totals: boolean;
  filtered: boolean;
  order: 'source' | 'label' | 'descending';
  share: 'value' | 'row' | 'column' | 'total';
}
export function checkSpec(spec: PivotSpec) {
  const { s, e } = rangeOf(spec.range);
  compileFilters(spec.where, s.c, e.c);
  if (s.r === e.r) throw new Error('Select a header row and at least one data row.');
  if (spec.detail !== undefined && spec.detail === spec.row)
    throw Error('Choose a different subgroup column.');
  if (spec.levels !== undefined) {
    if (
      !Array.isArray(spec.levels) ||
      spec.levels.length > 4 ||
      spec.detail === undefined ||
      new Set([spec.row, spec.detail, ...spec.levels]).size !== spec.levels.length + 2
    )
      throw Error('Choose up to four distinct additional subgroup columns.');
  }
  for (const k of [
    ...(spec.levels ?? []),
    spec.row,
    spec.value,
    ...(spec.detail === undefined ? [] : [spec.detail]),
    ...(spec.column === undefined ? [] : [spec.column]),
  ])
    if (!Number.isInteger(k) || k < s.c || k > e.c)
      throw new Error('Pivot columns must belong to the selected range.');
  if (
    (spec.top !== undefined && (!Number.isInteger(spec.top) || spec.top < 1 || spec.top > 50000)) ||
    [spec.groupBy, spec.columnGroup, spec.detailGroup].some(
      (p) =>
        p !== undefined &&
        !['value', 'year', 'quarter', 'month', 'week', 'weekday', 'half-year'].includes(p),
    ) ||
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
export type Bucket = Value[];
export function aggregate(values: Bucket, metric: PivotSpec['metric']): number | undefined {
  if (metric === 'count') return values.length;
  if (metric === 'blank count' || metric === 'nonblank count')
    return values.filter((v) => (v === '') === (metric === 'blank count')).length;
  if (metric === 'distinct') return new Set(values.filter((v) => v !== '')).size;
  const nums = values.filter((v): v is number => typeof v === 'number');
  if (metric === 'first number') return nums[0];
  if (metric === 'last number') return nums.at(-1);
  if (metric === 'zero count') return nums.filter((v) => v === 0).length;
  if (metric === 'unique count') {
    const unique = new Set<Value>(),
      seen = new Set<Value>();
    for (const value of values)
      if (value !== '') {
        if (seen.has(value)) unique.delete(value);
        else unique.add(value);
        seen.add(value);
      }
    return unique.size;
  }
  if (metric === 'numeric count') return nums.length;
  if (metric === 'positive count' || metric === 'negative count')
    return nums.filter((n) => (metric === 'positive count' ? n > 0 : n < 0)).length;
  if (!nums.length) return;
  const sum = nums.reduce((a, b) => a + b, 0);
  const mean = sum / nums.length;
  switch (metric) {
    case 'geometric mean':
      return nums.every((n) => n > 0)
        ? Math.exp(nums.reduce((s, n) => s + Math.log(n), 0) / nums.length)
        : undefined;
    case 'harmonic mean':
      return nums.every((n) => n > 0)
        ? nums.length / nums.reduce((s, n) => s + 1 / n, 0)
        : undefined;
    case 'root mean square': {
      const max = nums.reduce((m, n) => Math.max(m, Math.abs(n)), 0);
      return max ? max * Math.sqrt(nums.reduce((s, n) => s + (n / max) ** 2, 0) / nums.length) : 0;
    }
    case 'mode': {
      const counts = new Map<number, number>();
      let best: number | undefined;
      let count = 1;
      for (const value of nums) {
        const n = (counts.get(value) ?? 0) + 1;
        counts.set(value, n);
        if (n > count || (n === count && best !== undefined && value < best)) {
          count = n;
          best = value;
        }
      }
      return best;
    }
    case 'mean absolute deviation':
      return nums.reduce((n, v) => n + Math.abs(v - mean), 0) / nums.length;
    case 'population stdev':
    case 'population variance': {
      const v = nums.reduce((n, x) => n + (x - mean) ** 2, 0) / nums.length;
      return metric === 'population stdev' ? Math.sqrt(v) : v;
    }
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
    case '90th percentile':
    case '95th percentile':
    case 'interquartile range':
    case 'median absolute deviation': {
      nums.sort((a, b) => a - b);
      function percentile(q: number) {
        const p = (nums.length - 1) * q,
          i = Math.floor(p);
        return nums[i] + (nums[Math.ceil(p)] - nums[i]) * (p - i);
      }
      if (metric === 'interquartile range') return percentile(0.75) - percentile(0.25);
      if (metric === 'median absolute deviation') {
        const m = percentile(0.5);
        return aggregate(
          nums.map((n) => Math.abs(n - m)),
          'median',
        );
      }
      return percentile(
        metric === 'lower quartile'
          ? 0.25
          : metric === 'upper quartile'
            ? 0.75
            : metric === '90th percentile'
              ? 0.9
              : 0.95,
      );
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

export function groupKey(value: Value, period: PivotSpec['groupBy']) {
  if (!period || period === 'value' || value === '') return value;
  const date =
    typeof value === 'number'
      ? new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86400000)
      : new Date(String(value) + 'T00:00:00Z');
  if (
    !Number.isFinite(date.getTime()) ||
    date.getUTCFullYear() < 1900 ||
    date.getUTCFullYear() > 9999 ||
    (typeof value === 'string' && date.toISOString().slice(0, 10) !== value)
  )
    throw Error('Use ISO dates (YYYY-MM-DD) or Excel date serials for period groups.');
  if (period === 'weekday')
    return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][
      date.getUTCDay()
    ];
  if (period === 'half-year')
    return date.getUTCFullYear() + ' H' + (date.getUTCMonth() < 6 ? 1 : 2);
  if (period === 'week') {
    date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
    return date.toISOString().slice(0, 10);
  }
  return period === 'year'
    ? String(date.getUTCFullYear())
    : period === 'month'
      ? date.toISOString().slice(0, 7)
      : date.getUTCFullYear() + ' Q' + (1 + Math.floor(date.getUTCMonth() / 3));
}
