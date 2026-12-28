import { useMemo } from 'react';
import * as echarts from 'echarts';
import type { Item } from './model';
import { series } from './dataObjects';
export default function DataVisual({ object: o }: { object: Item }) {
  const chart = useMemo(() => {
    if (o.kind !== 'chart') return { src: '', error: '' };
    let view: echarts.ECharts | undefined;
    try {
      const data = series(o);
      view = echarts.init(null, undefined, {
        renderer: 'svg',
        ssr: true,
        width: o.width,
        height: o.height,
      });
      view.setOption({
        animation: false,
        backgroundColor: o.fill,
        color: ['#23845c', '#3568b0', '#b85d32', '#8753a3'],
        title: { text: o.text, left: 'center', textStyle: { color: o.color, fontSize: 18 } },
        legend: { top: 30, textStyle: { color: o.color } },
        grid: { top: 70, bottom: 40, left: 60, right: 20 },
        ...(o.chartKind === 'pie'
          ? {}
          : {
              xAxis: { type: 'category', data: data[0].labels, axisLabel: { color: o.color } },
              yAxis: { type: 'value', axisLabel: { color: o.color } },
            }),
        series:
          o.chartKind === 'pie'
            ? [
                {
                  type: 'pie',
                  top: 65,
                  data: data[0].values.map((value, i) => ({ name: data[0].labels[i], value })),
                },
              ]
            : data.map((s) => ({
                name: s.name,
                type: o.chartKind === 'line' ? 'line' : 'bar',
                data: s.values,
              })),
      });
      return {
        src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(view.renderToSVGString()),
        error: '',
      };
    } catch (e) {
      return { src: '', error: e instanceof Error ? e.message : 'Cannot render chart.' };
    } finally {
      view?.dispose();
    }
  }, [o]);
  if (o.kind === 'chart')
    return chart.error ? (
      <span role="alert">{chart.error}</span>
    ) : (
      <img src={chart.src} alt={o.text || 'Chart'} />
    );
  return (
    <table className="slide-data-table">
      <tbody>
        {o.rows?.map((row, r) => (
          <tr key={r}>
            {row.map((cell, c) => (r === 0 ? <th key={c}>{cell}</th> : <td key={c}>{cell}</td>))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
