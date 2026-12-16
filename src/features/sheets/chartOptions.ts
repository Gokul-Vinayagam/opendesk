import type { EChartsOption } from 'echarts';
import { address, rangeOf, type Chart, type Sheet, type Results } from './model';
export const chartKinds = [
  'Column',
  'Bar',
  'Stacked column',
  'Stacked bar',
  'Line',
  'Smooth line',
  'Step line',
  'Area',
  'Stacked area',
  'Scatter',
  'Bubble',
  'Pie',
  'Doughnut',
  'Rose',
  'Radar',
  'Funnel',
  'Gauge',
  'Heatmap',
  'Treemap',
  'Sunburst',
  'Boxplot',
  'Candlestick',
  'Histogram',
];
export function chartData(chart: Chart, sheet: Sheet, results: Results) {
  const { s, e } = rangeOf(chart.range);
  if ((e.r - s.r + 1) * (e.c - s.c + 1) > 5000) throw new Error('Charts accept up to 5,000 cells.');
  const rows: (string | number | boolean)[][] = [];
  for (let r = s.r; r <= e.r; r++) {
    const row = [];
    for (let c = s.c; c <= e.c; c++) row.push(results[sheet.id]?.[address(r, c)] ?? '');
    rows.push(row);
  }
  return rows;
}
export function chartOptions(chart: Chart, sheet: Sheet, results: Results): EChartsOption {
  const rows = chartData(chart, sheet, results),
    heads = rows[0] ?? [],
    body = rows.slice(1),
    labels = body.map((r) => String(r[0]));
  if (!body.length || heads.length < 2)
    throw new Error('Select headers and at least one data row with two columns.');
  const numericStart = ['Scatter', 'Bubble'].includes(chart.kind) ? 0 : 1;
  if (
    body.some((row) => row.slice(numericStart).some((v) => v !== '' && !Number.isFinite(Number(v))))
  )
    throw new Error('Chart data contains text or formula errors in a numeric column.');
  const values = body.map((r) => Number(r[1]) || 0),
    items = labels.map((name, i) => ({ name, value: values[i] }));
  const base: EChartsOption = {
    animation: false,
    title: { text: chart.title, left: 'center', textStyle: { fontSize: 16 } },
    aria: { enabled: true },
    tooltip: { trigger: 'item' },
    grid: { left: 65, right: 30, top: 65, bottom: 50 },
  };
  const kind = chart.kind;
  if (['Pie', 'Doughnut', 'Rose'].includes(kind))
    return {
      ...base,
      series: [
        {
          type: 'pie',
          radius: kind === 'Doughnut' ? ['35%', '65%'] : '65%',
          roseType: kind === 'Rose' ? 'area' : undefined,
          data: items,
        },
      ],
    };
  if (kind === 'Funnel')
    return { ...base, series: [{ type: 'funnel', top: 50, bottom: 25, data: items }] };
  if (kind === 'Gauge')
    return {
      ...base,
      series: [
        {
          type: 'gauge',
          min: 0,
          max: Math.max(100, ...values),
          detail: { formatter: '{value}' },
          data: items.slice(0, 1),
        },
      ],
    };
  if (kind === 'Treemap' || kind === 'Sunburst')
    return {
      ...base,
      series: [{ type: kind === 'Treemap' ? 'treemap' : 'sunburst', top: 50, data: items }],
    };
  if (kind === 'Radar')
    return {
      ...base,
      radar: {
        indicator: labels.map((name, i) => ({
          name,
          max: Math.max(1, ...body.map((r) => Number(r[i + 1]) || 0), ...values) * 1.2,
        })),
      },
      series: [
        {
          type: 'radar',
          data: heads
            .slice(1)
            .map((h, c) => ({ name: String(h), value: body.map((r) => Number(r[c + 1]) || 0) })),
        },
      ],
    };
  if (kind === 'Heatmap')
    return {
      ...base,
      xAxis: { type: 'category', data: heads.slice(1).map(String) },
      yAxis: { type: 'category', data: labels },
      visualMap: {
        min: 0,
        max: Math.max(1, ...body.flatMap((r) => r.slice(1).map(Number))),
        calculable: true,
        orient: 'horizontal',
        bottom: 0,
      },
      series: [
        {
          type: 'heatmap',
          data: body.flatMap((r, y) => r.slice(1).map((v, x) => [x, y, Number(v) || 0])),
        },
      ],
    };
  if (kind === 'Scatter' || kind === 'Bubble')
    return {
      ...base,
      xAxis: { type: 'value', name: String(heads[0]) },
      yAxis: { type: 'value', name: String(heads[1]) },
      series: [
        {
          type: 'scatter',
          data: body.map((r) => r.slice(0, 3).map(Number)),
          symbolSize:
            kind === 'Bubble'
              ? (v: number[]) => Math.min(60, Math.max(5, Math.sqrt(Math.abs(v[2] || 1)) * 3))
              : 10,
        },
      ],
    };
  if (kind === 'Boxplot' || kind === 'Candlestick') {
    if (heads.length < (kind === 'Boxplot' ? 6 : 5))
      throw new Error(
        kind +
          ' needs a label column plus ' +
          (kind === 'Boxplot' ? 'min, Q1, median, Q3, max' : 'open, close, low, high') +
          '.',
      );
    return {
      ...base,
      xAxis: { type: 'category', data: labels },
      yAxis: { type: 'value' },
      series: [
        {
          type: kind === 'Boxplot' ? 'boxplot' : 'candlestick',
          data: body.map((r) => r.slice(1, kind === 'Boxplot' ? 6 : 5).map(Number)),
        },
      ],
    };
  }
  if (kind === 'Histogram') {
    const min = Math.min(...values),
      max = Math.max(...values),
      width = (max - min || 1) / 10,
      bins = Array.from({ length: 10 }, () => 0);
    values.forEach((v) => bins[Math.min(9, Math.floor((v - min) / width))]++);
    return {
      ...base,
      xAxis: { type: 'category', data: bins.map((_, i) => (min + i * width).toFixed(1)) },
      yAxis: { type: 'value' },
      series: [{ type: 'bar', data: bins, barCategoryGap: '0%' }],
    };
  }
  const horizontal = kind.toLowerCase().includes('bar'),
    line = /Line|line|Area|area/.test(kind);
  return {
    ...base,
    legend: { top: 30 },
    xAxis: horizontal ? { type: 'value' } : { type: 'category', data: labels },
    yAxis: horizontal ? { type: 'category', data: labels } : { type: 'value' },
    series: heads.slice(1).map((h, c) => ({
      name: String(h),
      type: line ? 'line' : 'bar',
      data: body.map((r) => Number(r[c + 1]) || 0),
      smooth: kind === 'Smooth line',
      step: kind === 'Step line' ? 'middle' : undefined,
      stack: kind.startsWith('Stacked') ? 'total' : undefined,
      areaStyle: /area/i.test(kind) ? {} : undefined,
    })),
  };
}
