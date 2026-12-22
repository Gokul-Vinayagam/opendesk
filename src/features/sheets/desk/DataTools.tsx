import { useStudio } from './studio';
import { convert, duplicateCells, invoice, separate, table } from './data';
import { useState } from 'react';
import { Transfer } from './Transfer';
export function DataTools() {
  const { e, s, b, r, panel, stats, statsValue, change, open } = useStudio();
  const [delimiter, set] = useState(',');
  if (panel === 'Data analysis')
    return !stats ? (
      <p>Select up to 200,000 cells.</p>
    ) : (
      <>
        <p>Calculated values in {r}</p>
        <dl>
          {Object.entries(stats).map(([name, n]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{statsValue(n)}</dd>
            </div>
          ))}
        </dl>
        <button onClick={() => open('Duplicates')}>Inspect duplicates</button>
      </>
    );
  if (panel === 'Invoice maker')
    return (
      <>
        <p>
          Add a new invoice worksheet with ten items, quantity, unit price, tax rate and automatic
          totals. Edit the 18% sample rate in B13.
        </p>
        <button
          onClick={() =>
            e.act(() => {
              const t = invoice(b);
              e.change((book) => ({ ...book, sheets: [...book.sheets, t] }));
              e.setActive(t.id);
              e.select('A1');
              open('');
            })
          }
        >
          Create invoice
        </button>
      </>
    );
  if (panel === 'Group rows')
    return (
      <>
        <button
          onClick={() =>
            change((t) => ({
              ...t,
              groups: [
                ...(t.groups ?? []).filter((g) => g.range !== r),
                { range: r, hidden: false },
              ],
            }))
          }
        >
          Group {r}
        </button>
        {s.groups?.map((g) => (
          <div key={g.range} className="sh-cloud">
            {g.range}
            <button
              onClick={() =>
                change((t) => ({
                  ...t,
                  groups: t.groups?.map((a) => (a === g ? { ...a, hidden: !a.hidden } : a)),
                }))
              }
            >
              {g.hidden ? 'Show detail' : 'Hide detail'}
            </button>
            <button
              onClick={() => change((t) => ({ ...t, groups: t.groups?.filter((a) => a !== g) }))}
            >
              Ungroup
            </button>
          </div>
        ))}
      </>
    );
  if (panel === 'Text to columns')
    return (
      <>
        <p>Split a single column. Adjacent cells must be empty.</p>
        <label>
          Separator
          <input value={delimiter} onChange={(v) => set(v.target.value)} />
        </label>
        <button onClick={() => change((t) => separate(t, r, delimiter))}>Split text</button>
      </>
    );
  if (panel === 'Duplicates')
    return (
      <>
        <p>
          Check calculated values across {r}, ignoring blanks. Clearing repeats keeps the first
          occurrence of each value in reading order.
        </p>
        <button
          disabled={e.stale || e.calculating}
          onClick={() => change((t) => duplicateCells(t, r, e.values))}
        >
          Highlight duplicates
        </button>
        <button
          disabled={e.stale || e.calculating}
          onClick={() => change((t) => duplicateCells(t, r, e.values, true))}
        >
          Clear repeated values
        </button>
      </>
    );
  if (panel === 'Fill')
    return (
      <>
        <button onClick={() => e.fill('down')}>Fill down</button>
        <button onClick={() => e.fill('right')}>Fill right</button>
        <button onClick={e.clear}>Clear contents</button>
      </>
    );
  if (
    ['Get data', 'Refresh all', 'Subtotal', 'Merge sheets', 'Split sheets', 'Consolidate'].includes(
      panel,
    )
  )
    return <Transfer />;
  if (panel === 'Themes')
    return (
      <>
        {['#12684f', '#245b99', '#913f60', '#325260', '#824420'].map((color) => (
          <button
            key={color}
            style={{ background: color, color: 'white' }}
            onClick={() => change((t) => table(t, r, color))}
          >
            Apply to {r}
          </button>
        ))}
      </>
    );
  return (
    <>
      <p>Transform {r}. Only Values only replaces formulas with results.</p>
      {['Trim spaces', 'Uppercase', 'Lowercase', 'To number', 'To text', 'Values only'].map(
        (mode) => (
          <button
            key={mode}
            disabled={mode === 'Values only' && (e.stale || e.calculating)}
            onClick={() => change((t) => convert(t, r, mode, e.values))}
          >
            {mode}
          </button>
        ),
      )}
    </>
  );
}
