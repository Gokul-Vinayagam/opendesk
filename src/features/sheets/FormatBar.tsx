import {
  Bold,
  Italic,
  Underline,
  WrapText,
  Square,
  ArrowDownToLine,
  ArrowRightToLine,
  Merge,
  Split,
  PaintBucket,
  Baseline,
} from 'lucide-react';
const formats = {
  bold: Bold,
  italic: Italic,
  underline: Underline,
  wrap: WrapText,
  border: Square,
};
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
      {(['bold', 'italic', 'underline', 'wrap', 'border'] as const).map((key) => {
        const Icon = formats[key];
        const label = key[0].toUpperCase() + key.slice(1);
        return (
          <button
            key={key}
            title={label}
            aria-label={label}
            aria-pressed={Boolean(style[key])}
            onClick={() => apply({ [key]: !style[key] })}
          >
            <Icon size={17} />
          </button>
        );
      })}
      <label>
        Size
        <select value={style.size ?? 11} onChange={(e) => apply({ size: Number(e.target.value) })}>
          {[9, 10, 11, 12, 14, 16, 18, 24, 32].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <label className="ink-tool" title="Text color">
        <Baseline size={17} />
        <span className="sr-only">Text color</span>
        <input
          type="color"
          value={style.color ?? '#253c30'}
          onChange={(e) => apply({ color: e.target.value })}
        />
      </label>
      <label className="ink-tool" title="Fill color">
        <PaintBucket size={17} />
        <span className="sr-only">Fill color</span>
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
      <button title="Fill down" aria-label="Fill down" onClick={() => fill('down')}>
        <ArrowDownToLine size={18} />
        <span>Fill down</span>
      </button>
      <button title="Fill right" aria-label="Fill right" onClick={() => fill('right')}>
        <ArrowRightToLine size={18} />
        <span>Fill right</span>
      </button>
      <button title="Merge selection" aria-label="Merge selection" onClick={merge}>
        <Merge size={18} />
        <span>Merge selection</span>
      </button>
      <button title="Unmerge" aria-label="Unmerge" onClick={unmerge}>
        <Split size={18} />
        <span>Unmerge</span>
      </button>
    </div>
  );
}
