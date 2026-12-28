import { descendants, attribute } from './xml';
import type { SlideItem } from './slideModel';
export function editableFrame(
  el: Element,
  rels: Map<string, { path: string; type: string }>,
  read: (path: string) => Document,
): SlideItem {
  const xfrm = descendants(el, 'xfrm')[0],
    off = xfrm && descendants(xfrm, 'off')[0],
    ext = xfrm && descendants(xfrm, 'ext')[0];
  if (!off || !ext) throw new Error('unresolved data object geometry');
  const base = {
    x: Number(attribute(off, 'x')) / 9525,
    y: Number(attribute(off, 'y')) / 9525,
    width: Number(attribute(ext, 'cx')) / 9525,
    height: Number(attribute(ext, 'cy')) / 9525,
    fontSize: 24,
    color: '#202824',
    fill: '#ffffff',
  };
  const tbl = descendants(el, 'tbl')[0];
  if (tbl) {
    if (
      descendants(tbl, 'tc').some((c) =>
        ['gridSpan', 'rowSpan', 'hMerge', 'vMerge'].some(
          (a) => Number(attribute(c, a)) > 1 || (attribute(c, a) === '1' && a.endsWith('Merge')),
        ),
      )
    )
      throw new Error('merged table cells');
    const rows = descendants(tbl, 'tr').map((r) =>
      descendants(r, 'tc').map((c) =>
        descendants(c, 'p')
          .map((p) =>
            descendants(p, 't')
              .map((t) => t.textContent ?? '')
              .join(''),
          )
          .join('\n'),
      ),
    );
    return { ...base, kind: 'table', rows };
  }
  const link = descendants(el, 'chart')[0],
    path = link && rels.get(attribute(link, 'id'))?.path;
  if (!path) throw new Error('unsupported graphic frame');
  const doc = read(path);
  const plot = descendants(doc, 'plotArea')[0];
  if (!plot) throw new Error('chart plot is missing');
  const charts = Array.from(plot.children).filter((e) => e.localName.endsWith('Chart'));
  if (charts.length !== 1) throw new Error('combined charts');
  const chart = charts[0];
  const kind =
    chart.localName === 'barChart'
      ? 'column'
      : chart.localName === 'lineChart'
        ? 'line'
        : chart.localName === 'pieChart'
          ? 'pie'
          : undefined;
  if (!kind) throw new Error('unsupported chart type');
  if (kind === 'column' && attribute(descendants(chart, 'barDir')[0] ?? chart, 'val') === 'bar')
    throw new Error('horizontal bars');
  const group = descendants(chart, 'grouping')[0];
  if (group && !['standard', 'clustered'].includes(attribute(group, 'val')))
    throw new Error('stacked charts');
  const cached = (node: Element | undefined) => {
    if (!node) return [];
    const points = descendants(node, 'pt').sort(
      (a, b) => Number(attribute(a, 'idx')) - Number(attribute(b, 'idx')),
    );
    if (points.some((p, i) => Number(attribute(p, 'idx')) !== i))
      throw new Error('sparse chart data cache');
    return points.map((p) => descendants(p, 'v')[0]?.textContent ?? '');
  };
  const series = descendants(chart, 'ser').map((s, i) => ({
    name:
      cached(descendants(s, 'tx')[0])[0] ||
      descendants(descendants(s, 'tx')[0] ?? s, 'v')[0]?.textContent ||
      'Series ' + (i + 1),
    labels: cached(descendants(s, 'cat')[0]),
    values: cached(descendants(s, 'val')[0]),
  }));
  if (
    !series.length ||
    series.some(
      (s) =>
        !s.labels.length ||
        s.labels.length !== s.values.length ||
        JSON.stringify(s.labels) !== JSON.stringify(series[0].labels),
    )
  )
    throw new Error('incomplete chart data cache');
  const rows = [
    [
      descendants(descendants(doc, 'catAx')[0] ?? doc, 'title')
        .flatMap((t) => descendants(t, 't').map((v) => v.textContent ?? ''))
        .join('') || 'Category',
      ...series.map((s) => s.name),
    ],
    ...series[0].labels.map((label, i) => [label, ...series.map((s) => s.values[i])]),
  ];
  const title = Array.from(descendants(doc, 'chart')[0]?.children ?? []).find(
    (e) => e.localName === 'title',
  );
  return {
    ...base,
    kind: 'chart',
    chartKind: kind,
    rows,
    text: title
      ? descendants(title, 't')
          .map((t) => t.textContent ?? '')
          .join('')
      : '',
  };
}
