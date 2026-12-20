import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { utils, SSF } from 'xlsx';
import { address, rangeOf, type Sheet, type Results } from './model';
import { visibleRows, conditionColor } from './analysis';
import Sparkline from './Sparkline';
export default function Grid({
  sheet,
  values,
  selection,
  select,
  edit,
  paste,
  clear,
  copy,
}: {
  sheet: Sheet;
  values: Results;
  selection: string;
  select: (ref: string, extend?: boolean) => void;
  edit: (text?: string) => void;
  paste: (text: string) => void;
  clear: () => void;
  copy: () => string;
}) {
  const ref = useRef<HTMLDivElement>(null),
    [view, setView] = useState({ top: 0, left: 0, width: 800, height: 480 });
  useEffect(() => {
    const el = ref.current!;
    const observer = new ResizeObserver(() =>
      setView((v) => ({ ...v, width: el.clientWidth, height: el.clientHeight })),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const rows = useMemo(() => visibleRows(sheet, values), [sheet, values]),
    rowHeight = 44,
    header = 36;
  const offsets = useMemo(() => {
    const out = [52];
    for (let c = 0; c < sheet.cols; c++) out.push(out[c] + (sheet.widths[c] ?? 120));
    return out;
  }, [sheet.cols, sheet.widths]);
  useEffect(() => {
    const el = ref.current!,
      p = rangeOf(selection).s,
      index = rows.indexOf(p.r),
      left = offsets[p.c],
      right = offsets[p.c + 1];
    if (index >= 0) {
      if (index * rowHeight < el.scrollTop) el.scrollTop = index * rowHeight;
      if ((index + 2) * rowHeight > el.scrollTop + el.clientHeight)
        el.scrollTop = (index + 2) * rowHeight - el.clientHeight;
    }
    if (left < el.scrollLeft + 52) el.scrollLeft = left - 52;
    if (right > el.scrollLeft + el.clientWidth) el.scrollLeft = right - el.clientWidth;
  }, [selection, rows, offsets]);
  const first = Math.max(sheet.freeze, Math.floor(view.top / rowHeight) - 2),
    last = Math.min(rows.length, first + Math.ceil(view.height / rowHeight) + 5);
  const renderedRows = [...new Set([...rows.slice(0, sheet.freeze), ...rows.slice(first, last)])];
  const columns = Array.from({ length: sheet.cols }, (_, c) => c).filter(
    (c) =>
      c < sheet.freezeCols ||
      (offsets[c + 1] >= view.left && offsets[c] <= view.left + view.width + 120),
  );
  const selected = rangeOf(selection),
    merges = sheet.merges.map(rangeOf);
  const active = selection.split(':')[0];
  const move = (dr: number, dc: number, extend: boolean) => {
    const end = rangeOf(selection).e;
    const r = Math.max(0, Math.min(sheet.rows - 1, end.r + dr)),
      c = Math.max(0, Math.min(sheet.cols - 1, end.c + dc));
    select(address(r, c), extend);
    const el = ref.current!;
    if (r * rowHeight < el.scrollTop) el.scrollTop = r * rowHeight;
    if ((r + 2) * rowHeight > el.scrollTop + el.clientHeight)
      el.scrollTop = (r + 2) * rowHeight - el.clientHeight;
    if (offsets[c] < el.scrollLeft + 52) el.scrollLeft = offsets[c] - 52;
    if (offsets[c + 1] > el.scrollLeft + el.clientWidth)
      el.scrollLeft = offsets[c + 1] - el.clientWidth;
  };
  return (
    <div
      ref={ref}
      className="sheets-grid"
      role="grid"
      aria-label={sheet.name + ' worksheet'}
      aria-rowcount={sheet.rows + 1}
      aria-colcount={sheet.cols + 1}
      tabIndex={0}
      onScroll={(e) =>
        setView((v) => ({ ...v, top: e.currentTarget.scrollTop, left: e.currentTarget.scrollLeft }))
      }
      onCopy={(e) => {
        e.preventDefault();
        e.clipboardData.setData('text/plain', copy());
      }}
      onCut={(e) => {
        e.preventDefault();
        e.clipboardData.setData('text/plain', copy());
        clear();
      }}
      onPaste={(e) => {
        e.preventDefault();
        paste(e.clipboardData.getData('text/plain'));
      }}
      onKeyDown={(e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const moves: Record<string, [number, number]> = {
          ArrowDown: [1, 0],
          ArrowUp: [-1, 0],
          ArrowLeft: [0, -1],
          ArrowRight: [0, 1],
          Tab: [0, e.shiftKey ? -1 : 1],
          Enter: [1, 0],
        };
        if (moves[e.key]) {
          e.preventDefault();
          move(...moves[e.key], e.shiftKey && e.key !== 'Tab');
        } else if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          clear();
        } else if (e.key === 'F2') {
          e.preventDefault();
          edit();
        } else if (e.key.length === 1) {
          e.preventDefault();
          edit(e.key);
        }
      }}
    >
      <div
        className="sheets-canvas"
        style={{ width: offsets.at(-1), height: rows.length * rowHeight + header }}
      >
        <div
          className="sheet-corner"
          style={{ left: view.left, top: view.top }}
          aria-hidden="true"
        />
        {columns.map((c) => (
          <div
            role="columnheader"
            key={'h' + c}
            className="sheet-column"
            style={{
              left: offsets[c] + (c < sheet.freezeCols ? view.left : 0),
              top: view.top,
              width: sheet.widths[c] ?? 120,
              zIndex: c < sheet.freezeCols ? 15 : 10,
            }}
          >
            {utils.encode_col(c)}
          </div>
        ))}
        {renderedRows.map((r) => {
          const index = rows.indexOf(r),
            top = header + index * rowHeight + (index < sheet.freeze ? view.top : 0);
          return (
            <div role="row" aria-rowindex={r + 2} key={r}>
              <div
                className="sheet-row-number"
                role="rowheader"
                style={{ left: view.left, top, zIndex: index < sheet.freeze ? 14 : 8 }}
              >
                {r + 1}
              </div>
              {columns.map((c) => {
                const key = address(r, c),
                  cell = sheet.cells[key],
                  value = values[sheet.id]?.[key] ?? '',
                  merged = merges.find((m) => r >= m.s.r && r <= m.e.r && c >= m.s.c && c <= m.e.c);
                if (merged && (r !== merged.s.r || c !== merged.s.c)) return null;
                let text = String(value);
                try {
                  if (cell?.style?.format && typeof value === 'number')
                    text = SSF.format(cell.style.format, value);
                } catch {
                  /* Display the raw value for unrecognized custom formats. */
                }
                const isSelected =
                    r >= selected.s.r &&
                    r <= selected.e.r &&
                    c >= selected.s.c &&
                    c <= selected.e.c,
                  style: CSSProperties = {
                    left: offsets[c] + (c < sheet.freezeCols ? view.left : 0),
                    top,
                    width: merged ? offsets[merged.e.c + 1] - offsets[c] : (sheet.widths[c] ?? 120),
                    height: merged ? (merged.e.r - r + 1) * rowHeight : rowHeight,
                    zIndex: index < sheet.freeze || c < sheet.freezeCols ? 6 : 1,
                    fontWeight: cell?.style?.bold ? 700 : 400,
                    fontStyle: cell?.style?.italic ? 'italic' : undefined,
                    textDecoration: cell?.style?.underline ? 'underline' : undefined,
                    fontSize: cell?.style?.size,
                    color: cell?.style?.color,
                    background: conditionColor(sheet, key, value) ?? cell?.style?.background,
                    textAlign: cell?.style?.align ?? (typeof value === 'number' ? 'right' : 'left'),
                    whiteSpace: cell?.style?.wrap ? 'normal' : 'nowrap',
                    border: cell?.style?.border ? '1px solid #77877e' : undefined,
                  };
                return (
                  <div
                    role="gridcell"
                    aria-colindex={c + 2}
                    aria-selected={isSelected}
                    aria-label={key + (text ? ': ' + text : '')}
                    key={key}
                    className={
                      'sheet-cell' +
                      (isSelected ? ' selected' : '') +
                      (key === active ? ' active' : '')
                    }
                    style={style}
                    title={cell?.comment ?? text}
                    onClick={(e) => {
                      select(key, e.shiftKey);
                      ref.current?.focus();
                    }}
                    onDoubleClick={() => {
                      select(key);
                      edit();
                    }}
                  >
                    {cell?.spark ? (
                      <Sparkline range={cell.spark} sheet={sheet} values={values} />
                    ) : (
                      text
                    )}
                    {cell?.comment && (
                      <span className="cell-comment" aria-label={'Comment: ' + cell.comment} />
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
