import { formats, numeral, type NumberStyle } from '../../../lib/numbering';
import { useWords } from '../../../lib/locale';
import FirstPage from '../FirstPage';
import { useState } from 'react';
import { useTools } from './context';
import { paperDesign } from './layout';
import { dimensions } from '../model';
export function Layout() {
  const t = useWords();
  const { doc, state, close, panel } = useTools();
  const [s, change] = useState(doc.setup);
  const [d, set] = useState(() => paperDesign(s));
  const [unit, units] = useState('mm');
  const scale = unit === 'in' ? 25.4 : 1;
  const ok = ['top', 'bottom', 'left', 'right'].every(
    (k) => Number(d[k as keyof typeof d]) >= 10 && Number(d[k as keyof typeof d]) <= 40,
  );
  const [width, height] = dimensions(s);
  const narrow = (width - d.left - d.right - (d.columns - 1) * 8) / d.columns < 30;
  return (
    <>
      <div className="wd-row">
        <label>
          Units
          <select value={unit} onChange={(v) => units(v.target.value)}>
            <option>mm</option>
            <option>in</option>
          </select>
        </label>
        <label>
          Columns
          <select
            value={d.columns}
            onChange={(v) => set({ ...d, columns: Number(v.target.value) })}
          >
            {[1, 2, 3].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          Text direction
          <select
            value={d.direction}
            onChange={(v) => set({ ...d, direction: v.target.value === 'rtl' ? 'rtl' : 'ltr' })}
          >
            <option value="ltr">Left to right</option>
            <option value="rtl">Right to left</option>
          </select>
        </label>
      </div>
      <div className="wd-four">
        {(['top', 'bottom', 'left', 'right'] as const).map((k) => (
          <label key={k}>
            {k} margin
            <input
              key={unit}
              type="number"
              step="any"
              defaultValue={Number((d[k] / scale).toFixed(3))}
              onChange={(v) => set({ ...d, [k]: +v.target.value * scale })}
            />
          </label>
        ))}
      </div>
      {(!ok || narrow) && (
        <p role="alert">Use 10–40 mm margins and keep each column at least 30 mm wide.</p>
      )}
      <div className="wd-row">
        <label>
          Page color
          <input
            type="color"
            value={d.background}
            onChange={(v) => set({ ...d, background: v.target.value })}
          />
        </label>
        <label>
          Accent
          <input
            type="color"
            value={d.accent}
            onChange={(v) => set({ ...d, accent: v.target.value })}
          />
        </label>
        {(['Classic', 'Sage', 'Midnight', 'Sand'] as const).map((name, i) => (
          <button
            key={name}
            onClick={() =>
              set({
                ...d,
                background: ['#ffffff', '#f4faf6', '#eef4ff', '#fffaee'][i],
                accent: ['#245493', '#126445', '#253569', '#874008'][i],
              })
            }
          >
            {name}
          </button>
        ))}
      </div>
      <div className="wd-row">
        {(
          [
            ['border', 'Page border'],
            ['grid', 'Manuscript grid'],
            ['lines', 'Line numbers'],
            ['separator', 'Note separator'],
          ] as const
        ).map(([key, label]) => (
          <label key={key}>
            <input
              type="checkbox"
              checked={d[key]}
              onChange={() => set({ ...d, [key]: !d[key] })}
            />
            {label}
          </label>
        ))}
      </div>
      <label>
        Watermark
        <input
          maxLength={60}
          value={d.watermark}
          onChange={(v) => set({ ...d, watermark: v.target.value })}
        />
      </label>
      <div className="wd-row">
        <label>
          Header
          <input
            value={s.header}
            maxLength={120}
            onChange={(v) => change({ ...s, header: v.target.value })}
          />
        </label>
        <label>
          Footer
          <input
            value={s.footer}
            maxLength={120}
            onChange={(v) => change({ ...s, footer: v.target.value })}
          />
        </label>
      </div>
      <div className="wd-row">
        <label>
          <input
            type="checkbox"
            checked={s.numbers}
            onChange={() => change({ ...s, numbers: !s.numbers })}
          />
          Page numbers
        </label>
        <label>
          {t('Page number format')}
          <select
            value={d.numbering}
            onChange={(e) => set({ ...d, numbering: e.target.value as NumberStyle })}
          >
            {formats.map((f) => (
              <option value={f} key={f}>
                {[1, 2, 3].map((n) => numeral(n, f)).join(', ')}
              </option>
            ))}
          </select>
        </label>
        <FirstPage setup={s} change={change} />
        {s.numbers && (
          <label>
            <input
              type="checkbox"
              checked={!!s.totalPages}
              onChange={(e) => change({ ...s, totalPages: e.target.checked })}
            />
            Include total pages in print and export
          </label>
        )}
        <label>
          Start at
          <input
            type="number"
            min={1}
            max={9999}
            value={d.start}
            onChange={(v) => set({ ...d, start: Number(v.target.value) })}
          />
        </label>
      </div>
      <small>
        {width} × {height} mm · Document-wide settings. Writer numbers paragraphs, Word numbers
        lines. The manuscript grid is a writing guide. Check print preview for column breaks.
        Watermarks and page borders print in PDF.
      </small>
      <button
        disabled={!ok || narrow || !Number.isInteger(d.start) || d.start < 1 || d.start > 9999}
        onClick={() => {
          state.change((doc) => ({ ...doc, setup: { ...s, design: d } }));
          close();
        }}
      >
        Apply {panel.toLowerCase()}
      </button>
    </>
  );
}
export function Sections() {
  const { e, close } = useTools();
  const sections = [{ start: 1, end: 0 }];
  e.state.doc.forEach((n, pos) => {
    if (n.type.name === 'sectionBreak') {
      sections[sections.length - 1].end = pos;
      sections.push({ start: pos + 2, end: 0 });
    }
  });
  return (
    <>
      {sections.map((s, i) => (
        <div className="wd-row" key={s.start}>
          <button
            onClick={() => {
              e.chain()
                .setTextSelection(Math.min(e.state.doc.content.size, s.start))
                .scrollIntoView()
                .run();
              close();
            }}
          >
            Section {i + 1}
          </button>
          {s.end > 0 && (
            <button onClick={() => e.commands.deleteRange({ from: s.end, to: s.end + 1 })}>
              Remove section break
            </button>
          )}
        </div>
      ))}
      <p>Removing a break joins sections and keeps both sections’ text.</p>
    </>
  );
}
