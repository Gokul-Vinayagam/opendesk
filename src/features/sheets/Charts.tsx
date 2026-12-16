import { useEffect, useMemo, useRef, useState } from 'react';
import * as echarts from 'echarts';
import { chartOptions, chartKinds, chartData } from './chartOptions';
import type { Sheet, Results, Chart } from './model';
function ChartView({
  chart,
  sheet,
  values,
  remove,
}: {
  chart: Chart;
  sheet: Sheet;
  values: Results;
  remove: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null),
    engine = useRef<echarts.ECharts>();
  const config = useMemo(() => {
    try {
      return { option: chartOptions(chart, sheet, values), error: '' };
    } catch (e) {
      return { option: {}, error: e instanceof Error ? e.message : 'Cannot chart this selection.' };
    }
  }, [chart, sheet, values]);
  const error = config.error;
  useEffect(() => {
    const host = ref.current!;
    const view = echarts.init(host, undefined, { renderer: 'canvas' });
    engine.current = view;
    view.setOption(config.option);
    const resize = new ResizeObserver(() => view.resize());
    resize.observe(host);
    return () => {
      resize.disconnect();
      view.dispose();
    };
  }, [config]);
  return (
    <article className="sheet-chart">
      <div ref={ref} className="chart-canvas" role="img" aria-label={chart.title} />
      {error && <p role="alert">{error}</p>}
      <button
        onClick={() => {
          const link = document.createElement('a');
          link.download = chart.title + '.png';
          link.href = engine.current!.getDataURL({
            type: 'png',
            pixelRatio: 2,
            backgroundColor: '#ffffff',
          });
          link.click();
        }}
      >
        Download chart image
      </button>
      <button onClick={remove}>Remove chart</button>
      <details>
        <summary>Chart data</summary>
        <table>
          {chartData(chart, sheet, values).map((row, i) => (
            <tbody key={i}>
              <tr>
                {row.map((v, c) => (
                  <td key={c}>{String(v)}</td>
                ))}
              </tr>
            </tbody>
          ))}
        </table>
      </details>
    </article>
  );
}
export default function Charts({
  sheet,
  values,
  selection,
  update,
  act,
}: {
  sheet: Sheet;
  values: Results;
  selection: string;
  update: (fn: (s: Sheet) => Sheet) => void;
  act: (fn: () => void) => void;
}) {
  const [kind, setKind] = useState('Column'),
    [title, setTitle] = useState('Chart');
  return (
    <section>
      <div className="sheets-tools">
        <label>
          Chart title
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label>
          Chart type
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            {chartKinds.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <button
          onClick={() =>
            act(() => {
              const chart = { id: crypto.randomUUID(), kind, title, range: selection };
              chartOptions(chart, sheet, values);
              update((s) => ({ ...s, charts: [...s.charts, chart] }));
            })
          }
        >
          Chart selection
        </button>
      </div>
      <p>
        Include headings in the first row and labels in the first column. Charts update with
        calculated values. Scatter/bubble use numeric X, Y and optional size columns.
      </p>
      <div className="sheet-charts">
        {sheet.charts.map((chart) => (
          <ChartView
            key={chart.id}
            chart={chart}
            sheet={sheet}
            values={values}
            remove={() =>
              update((s) => ({ ...s, charts: s.charts.filter((c) => c.id !== chart.id) }))
            }
          />
        ))}
      </div>
    </section>
  );
}
