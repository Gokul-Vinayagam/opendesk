import FirstPage from './FirstPage';
import type { PageSetup } from './model';
export default function LayoutTools({
  setup: s,
  change,
}: {
  setup: PageSetup;
  change: (s: PageSetup) => void;
}) {
  return (
    <>
      <label>
        Paper size
        <select
          aria-label="Paper size"
          value={s.size}
          onChange={(v) => change({ ...s, size: v.target.value as PageSetup['size'] })}
        >
          {['A4', 'Letter', 'A5', 'A3', 'Legal', 'B5', 'Envelope DL'].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <label>
        Orientation
        <select
          aria-label="Orientation"
          value={s.landscape ? 'landscape' : 'portrait'}
          onChange={(v) => change({ ...s, landscape: v.target.value === 'landscape' })}
        >
          <option value="portrait">Portrait</option>
          <option value="landscape">Landscape</option>
        </select>
      </label>
      <label>
        Margins (mm)
        <input
          type="number"
          min="10"
          max="40"
          value={s.margin}
          onChange={(v) =>
            change({
              ...s,
              design: {
                ...s.design,
                top: undefined,
                right: undefined,
                bottom: undefined,
                left: undefined,
              },
              margin: Math.max(10, Math.min(40, Number(v.target.value))),
            })
          }
        />
      </label>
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
      <label>
        <input
          type="checkbox"
          checked={s.numbers}
          onChange={(v) => change({ ...s, numbers: v.target.checked })}
        />
        Page numbers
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
      <span>Section breaks start a new page; page settings apply to the whole document.</span>
    </>
  );
}
