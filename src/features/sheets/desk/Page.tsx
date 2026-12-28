import { useStudio } from './studio';
import { position } from '../model';
import type { Paper } from './properties';
export default function Page() {
  const { change, s, k, r, tab, patch } = useStudio(),
    p = s.paper ?? {},
    line = position(k).r + 1,
    breaks = p.breaks ?? [];
  const edit = (opts: Paper) => change((t) => ({ ...t, paper: { ...t.paper, ...opts } }));
  return (
    <>
      <fieldset disabled={s.protected}>
        <label>
          Paper size
          <select
            value={p.size ?? 'A4'}
            onChange={(v) => edit({ size: v.target.value as Paper['size'] })}
          >
            {['A4', 'Letter', 'Legal', 'A3'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Orientation
          <select
            value={s.landscape ? 'Landscape' : 'Portrait'}
            onChange={(v) => change((t) => ({ ...t, landscape: v.target.value === 'Landscape' }))}
          >
            <option>Portrait</option>
            <option>Landscape</option>
          </select>
        </label>
        <label>
          Margins
          <select value={p.margin ?? 15} onChange={(v) => edit({ margin: +v.target.value })}>
            {[10, 15, 20, 25, 30].map((n) => (
              <option key={n} value={n}>
                {n} mm
              </option>
            ))}
          </select>
        </label>
        <label>
          Print scaling
          <select value={p.scale ?? 100} onChange={(v) => edit({ scale: +v.target.value })}>
            {[50, 75, 90, 100, 110, 125, 150, 200].map((n) => (
              <option key={n} value={n}>
                {n}%
              </option>
            ))}
          </select>
        </label>
        <button onClick={() => change((t) => ({ ...t, printArea: r }))}>
          Print selection · {r}
        </button>
        <button onClick={() => change((t) => ({ ...t, printArea: '' }))}>Clear print area</button>
        {(['header', 'footer', 'watermark'] as const).map((key) => (
          <label key={key}>
            {key[0].toUpperCase() + key.slice(1)}
            <input
              maxLength={200}
              value={p[key] ?? ''}
              onChange={(v) => edit({ [key]: v.target.value })}
            />
          </label>
        ))}
        <label>
          Background
          <input
            type="color"
            value={p.background ?? '#ffffff'}
            onChange={(v) => edit({ background: v.target.value })}
          />
        </label>
        {(['headings', 'grid', 'titles'] as const).map((key, i) => (
          <label key={key}>
            <input
              type="checkbox"
              checked={p[key] ?? key === 'grid'}
              onChange={(v) => edit({ [key]: v.target.checked })}
            />
            {['Print headings', 'Print gridlines', 'Repeat first row in print and Excel'][i]}
          </label>
        ))}
        <button
          onClick={() => {
            edit({
              breaks: breaks.includes(line)
                ? breaks.filter((n) => n !== line)
                : [...breaks, line].sort((a, b) => a - b),
            });
            patch({ breaks: true });
          }}
        >
          {breaks.includes(line) ? 'Remove' : 'Insert'} break after row {line}
        </button>
        <button onClick={() => edit({ breaks: [] })}>Clear breaks</button>
        <small>
          Dashed guides every 35 rows are approximate. Preview the print area before exporting.
        </small>
      </fieldset>
      <button onClick={() => tab('File')}>Print and export</button>
    </>
  );
}
