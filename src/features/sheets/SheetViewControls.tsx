import type { useSheetEditor } from './useSheetEditor';
export default function SheetViewControls({ e }: { e: ReturnType<typeof useSheetEditor> }) {
  const sheet = e.sheet!,
    range = e.selection;
  return (
    <div className="sheets-status">
      <span role="status" aria-label="Calculation status">
        {e.calculating ? 'Calculating…' : 'Calculated'}
      </span>
      <span>
        {sheet.rows.toLocaleString()} rows × {sheet.cols} columns
      </span>
      <button onClick={e.recalculate}>Recalculate</button>
      {e.busy && <button onClick={e.cancel}>Cancel processing</button>}
      {!sheet.protected && (
        <>
          {' '}
          <label>
            Freeze rows
            <select
              value={sheet.freeze}
              onChange={(event) =>
                e.act(() => e.update((s) => ({ ...s, freeze: Number(event.target.value) })))
              }
            >
              {[0, 1, 2, 3, 5, 10].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label>
            Freeze columns
            <select
              value={sheet.freezeCols}
              onChange={(event) =>
                e.act(() => e.update((s) => ({ ...s, freezeCols: Number(event.target.value) })))
              }
            >
              {[0, 1, 2, 3].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <button
            onClick={() =>
              e.act(() => e.update((s) => ({ ...s, rows: Math.min(50000, s.rows + 100) })))
            }
          >
            + 100 rows
          </button>
          <button
            onClick={() =>
              e.act(() => e.update((s) => ({ ...s, cols: Math.min(1000, s.cols + 10) })))
            }
          >
            + 10 columns
          </button>
          <label>
            Column width
            <input
              type="number"
              min="60"
              max="500"
              defaultValue="120"
              onBlur={(event) =>
                e.act(() => {
                  const width = Number(event.target.value);
                  if (width < 60 || width > 500)
                    throw new Error('Column width must be 60–500 pixels.');
                  e.update((s) => ({
                    ...s,
                    widths: {
                      ...s.widths,
                      [range
                        .match(/^[A-Z]+/)![0]
                        .split('')
                        .reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1]: width,
                    },
                  }));
                })
              }
            />
          </label>
        </>
      )}
    </div>
  );
}
