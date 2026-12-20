import type { Style } from './model';
export default function FormatBar({
  style,
  apply,
  fill,
  merge,
  unmerge,
}: {
  style: Style;
  apply: (style: Style) => void;
  fill: (direction: 'down' | 'right') => void;
  merge: () => void;
  unmerge: () => void;
}) {
  return (
    <div className="sheets-tools" aria-label="Cell formatting">
      {(['bold', 'italic', 'underline', 'wrap', 'border'] as const).map((key) => (
        <button
          key={key}
          aria-pressed={Boolean(style[key])}
          onClick={() => apply({ [key]: !style[key] })}
        >
          {key[0].toUpperCase() + key.slice(1)}
        </button>
      ))}
      <label>
        Size
        <select value={style.size ?? 11} onChange={(e) => apply({ size: Number(e.target.value) })}>
          {[9, 10, 11, 12, 14, 16, 18, 24, 32].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <label>
        Text color
        <input
          type="color"
          value={style.color ?? '#253c30'}
          onChange={(e) => apply({ color: e.target.value })}
        />
      </label>
      <label>
        Fill color
        <input
          type="color"
          value={style.background ?? '#ffffff'}
          onChange={(e) => apply({ background: e.target.value })}
        />
      </label>
      <label>
        Alignment
        <select
          value={style.align ?? 'left'}
          onChange={(e) => apply({ align: e.target.value as Style['align'] })}
        >
          {['left', 'center', 'right'].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <label>
        Number format
        <select
          value={style.format ?? 'General'}
          onChange={(e) => apply({ format: e.target.value })}
        >
          {Object.entries({
            General: 'General',
            '0': 'Integer',
            '0.00': 'Decimal',
            '#,##0.00': 'Thousands',
            '0.00%': 'Percent',
            '$#,##0.00': 'Currency',
            'yyyy-mm-dd': 'Date',
            'hh:mm': 'Time',
          }).map(([v, label]) => (
            <option value={v} key={v}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <button onClick={() => fill('down')}>Fill down</button>
      <button onClick={() => fill('right')}>Fill right</button>
      <button onClick={merge}>Merge selection</button>
      <button onClick={unmerge}>Unmerge</button>
    </div>
  );
}
