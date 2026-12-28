import { useState } from 'react';
import { useStudio, initial } from './studio';
import { address } from '../model';
export function View() {
  const { view, patch, panel, e, b, open } = useStudio(),
    [saved, set] = useState<typeof initial>();
  if (panel === 'Split window')
    return (
      <>
        <p>Compare a read-only worksheet alongside the active grid.</p>
        <label>
          Reference sheet
          <select value={view.split} onChange={(v) => patch({ split: v.target.value })}>
            <option value="">Off</option>
            {b.sheets.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <input type="checkbox" checked={view.sync} onChange={() => patch({ sync: !view.sync })} />
          Synchronous scrolling
        </label>
        <button onClick={() => patch({ split: '', sync: false })}>Reset window</button>
      </>
    );
  if (panel === 'Task pane')
    return (
      <>
        {b.sheets.map((t) => (
          <button
            key={t.id}
            onClick={() => {
              e.setActive(t.id);
              e.select('A1');
            }}
          >
            {t.name} · {Object.keys(t.cells).length} stored cells
          </button>
        ))}
        {['Data analysis', 'Comments', 'Name manager', 'Error checking'].map((name) => (
          <button key={name} onClick={() => open(name)}>
            {name}
          </button>
        ))}
      </>
    );
  return (
    <>
      <Zoom />
      <button onClick={() => patch(initial)}>Reset view</button>
      <button
        onClick={() =>
          e.act(() => {
            localStorage.setItem('sheet-view-' + b.id, JSON.stringify(view));
            set(view);
          })
        }
      >
        Save custom view on this device
      </button>
      <button
        onClick={() =>
          e.act(() => {
            const raw = localStorage.getItem('sheet-view-' + b.id);
            if (!raw) throw Error('Save a custom view first.');
            patch(JSON.parse(raw));
          })
        }
      >
        Restore custom view
      </button>
      {saved && <small>View saved at {saved.zoom}%.</small>}
    </>
  );
}
export function Zoom() {
  const { view, patch } = useStudio();
  return (
    <label className="sh-zoom">
      <input
        type="range"
        aria-label="Sheet zoom"
        min="50"
        max="200"
        step="5"
        value={view.zoom}
        onChange={(v) => patch({ zoom: +v.target.value })}
      />
      {view.zoom}%
    </label>
  );
}
export function Mirror() {
  const { b, e, view } = useStudio();
  const t = b.sheets.find((a) => a.id === view.split),
    [p, set] = useState([0, 0]);
  if (!t) return null;
  const h = Math.round((38 * view.zoom) / 100),
    w = Math.round((120 * view.zoom) / 100);
  return (
    <div
      className="sh-mirror"
      onScroll={(ev) => {
        const el = ev.currentTarget;
        set([Math.floor(el.scrollTop / h), Math.floor(el.scrollLeft / w)]);
        if (view.sync)
          el.parentElement?.querySelector('.sheets-grid')?.scrollTo(el.scrollLeft, el.scrollTop);
      }}
    >
      <div style={{ position: 'relative', height: t.rows * h + 36, width: t.cols * w + 52 }}>
        <strong>{t.name} · Reference</strong>
        {Array.from({ length: Math.max(0, Math.min(65, t.rows - p[0])) }, (_, i) =>
          Array.from({ length: Math.max(0, Math.min(20, t.cols - p[1])) }, (_, j) => {
            const r = p[0] + i,
              c = p[1] + j,
              k = address(r, c);
            return (
              <div
                className="sheet-cell"
                key={k}
                style={{ top: 36 + h * r, left: 52 + w * c, width: w, height: h }}
                title={k}
              >
                <small>{k} </small>
                {String(e.values[t.id]?.[k] ?? '')}
              </div>
            );
          }),
        )}
      </div>
    </div>
  );
}
