import type { CSSProperties } from 'react';
import { SSF } from 'xlsx';
import { type Cell, type Value } from '../model';
import { useStudio } from './studio';
import Sparkline from '../Sparkline';
import { within } from './properties';
export function GridCell({
  cell,
  code,
  value,
  style,
  selected,
  focus,
  axis,
}: {
  cell?: Cell;
  code: string;
  value: Value;
  style: CSSProperties;
  selected: boolean;
  focus: () => void;
  axis: boolean;
}) {
  const { e, s, k, view, patch, select, refs, open } = useStudio(),
    a = cell?.style;
  let text = String(value);
  try {
    if (a?.format && typeof value === 'number') text = SSF.format(a.format, value);
  } catch {
    /* Keep raw value. */
  }
  if (view.expressions && cell?.input.startsWith('=')) text = cell.input;
  const marked = refs.slice(0, 100).some((r) => r.sheet === s && within(code, r.range));
  return (
    <div
      role="gridcell"
      data-address={code}
      aria-selected={selected}
      aria-label={code + (text ? ': ' + text : '')}
      className={
        'sheet-cell' +
        (selected ? ' selected' : '') +
        (code === k ? ' active' : '') +
        (axis && view.highlight ? ' sh-axis' : '') +
        (marked ? ' sh-match' : '')
      }
      style={{
        ...style,
        display: 'flex',
        alignItems:
          a?.vertical === 'top' ? 'flex-start' : a?.vertical === 'bottom' ? 'flex-end' : 'center',
        fontFamily: a?.font,
        paddingLeft: 8 + (a?.indent ?? 0) * 8,
        textDecoration:
          [a?.strike ? 'line-through' : '', a?.underline ? 'underline' : ''].join(' ').trim() ||
          undefined,
      }}
      title={cell?.comment ?? text}
      onClick={(ev) => {
        select(code, ev.shiftKey);
        focus();
      }}
      onDoubleClick={() => {
        select(code);
        if (cell?.picture) open('Pictures');
        else if (!view.formula) {
          patch({ formula: true });
          requestAnimationFrame(() => e.edit());
        } else e.edit();
      }}
    >
      {cell?.picture ? (
        <img draggable={false} alt={text || 'Cell image'} src={cell.picture} />
      ) : cell?.spark ? (
        <Sparkline range={cell.spark} sheet={s} values={e.values} />
      ) : (
        <span
          style={{
            width: '100%',
            transform: a?.rotation ? 'rotate(' + -a.rotation + 'deg)' : undefined,
          }}
        >
          {cell?.link ? (
            <a href={cell.link} target="_blank" rel="noopener noreferrer">
              {text || cell.link}
            </a>
          ) : (
            text
          )}
        </span>
      )}
      {view.comments && cell?.comment && (
        <span className="cell-comment" aria-label={'Comment: ' + cell.comment} />
      )}
    </div>
  );
}
