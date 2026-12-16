import { useState } from 'react';
import { utils } from 'xlsx';
import { addresses, rangeOf, type Sheet, type Book, type Results } from './model';
import { sortedSheet } from './operations';
import ValidationPanel from './ValidationPanel';
import { pivot } from './analysis';
export default function DataPanel({
  sheet,
  book,
  selection,
  results,
  update,
  change,
  act,
}: {
  sheet: Sheet;
  book: Book;
  selection: string;
  results: Results;
  update: (fn: (s: Sheet) => Sheet) => void;
  change: (fn: (b: Book) => Book) => void;
  act: (fn: () => void) => void;
}) {
  const [column, setColumn] = useState('A'),
    [filter, setFilter] = useState(''),
    [name, setName] = useState(''),
    [valueCol, setValueCol] = useState('B'),
    [aggregate, setAggregate] = useState('sum');
  const col = () => {
    if (!/^[A-Z]{1,3}$/i.test(column)) throw new Error('Enter a column such as A.');
    return utils.decode_col(column.toUpperCase());
  };
  return (
    <div className="sheets-panel">
      <section>
        <h3>Sort and filter</h3>
        <p>
          Sort the selected range; exclude its heading row. Filters search the whole worksheet,
          keeping row 1 visible.
        </p>
        <label>
          Data column
          <input value={column} onChange={(e) => setColumn(e.target.value)} />
        </label>
        <button
          onClick={() => act(() => update((s) => sortedSheet(s, selection, col(), false, results)))}
        >
          Sort ascending
        </button>
        <button
          onClick={() => act(() => update((s) => sortedSheet(s, selection, col(), true, results)))}
        >
          Sort descending
        </button>
        <label>
          Filter contains
          <input value={filter} onChange={(e) => setFilter(e.target.value)} />
        </label>
        <button
          onClick={() =>
            act(() => update((s) => ({ ...s, filters: { ...s.filters, [col()]: filter } })))
          }
        >
          Apply filter
        </button>
        <button onClick={() => update((s) => ({ ...s, filters: {} }))}>Clear filters</button>
      </section>
      <ValidationPanel sheet={sheet} selection={selection} update={update} act={act} />
      <section>
        <h3>Named ranges</h3>
        <label>
          Range name
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <button
          onClick={() =>
            act(() => {
              if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) || /^[A-Z]+\d+$/i.test(name))
                throw new Error('Use a name such as Revenue, not a cell address.');
              rangeOf(selection);
              change((b) => ({
                ...b,
                names: { ...b.names, [name.toUpperCase()]: { sheet: sheet.id, range: selection } },
              }));
            })
          }
        >
          Name selection
        </button>
        {Object.entries(book.names).map(([n, v]) => (
          <p key={n}>
            {n}: {book.sheets.find((s) => s.id === v.sheet)?.name}!{v.range}
            <button
              aria-label={'Delete name ' + n}
              onClick={() =>
                change((b) => ({
                  ...b,
                  names: Object.fromEntries(Object.entries(b.names).filter(([key]) => key !== n)),
                }))
              }
            >
              Remove
            </button>
          </p>
        ))}
      </section>
      <section>
        <h3>Pivot summary</h3>
        <p>
          Select a table including headings. Creates a values snapshot in a new worksheet;
          regenerate it after source changes.
        </p>
        <label>
          Group column
          <input value={column} onChange={(e) => setColumn(e.target.value)} />
        </label>
        <label>
          Value column
          <input value={valueCol} onChange={(e) => setValueCol(e.target.value)} />
        </label>
        <label>
          Aggregate
          <select value={aggregate} onChange={(e) => setAggregate(e.target.value)}>
            {['sum', 'count', 'average', 'min', 'max'].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <button
          onClick={() =>
            act(() => {
              if (!/^[A-Z]{1,3}$/i.test(valueCol)) throw new Error('Enter a valid value column.');
              const result = pivot(
                sheet,
                selection,
                col(),
                utils.decode_col(valueCol.toUpperCase()),
                aggregate,
                results,
              );
              result.name = 'Pivot ' + (book.sheets.length + 1);
              change((b) => ({ ...b, sheets: [...b.sheets, result] }));
            })
          }
        >
          Create pivot sheet
        </button>
      </section>
      <section>
        <h3>Cell notes and sparklines</h3>
        <label>
          Comment
          <textarea
            value={sheet.cells[selection.split(':')[0]]?.comment ?? ''}
            onChange={(e) => {
              const text = e.target.value;
              update((s) => ({
                ...s,
                cells: {
                  ...s.cells,
                  [selection.split(':')[0]]: {
                    ...s.cells[selection.split(':')[0]],
                    input: s.cells[selection.split(':')[0]]?.input ?? '',
                    comment: text,
                  },
                },
              }));
            }}
          />
        </label>
        <label>
          Sparkline range
          <input
            placeholder="A1:A10"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                const range = e.currentTarget.value;
                act(() => {
                  addresses(range, 1000);
                  const key = selection.split(':')[0];
                  update((s) => ({
                    ...s,
                    cells: {
                      ...s.cells,
                      [key]: { ...s.cells[key], input: s.cells[key]?.input ?? '', spark: range },
                    },
                  }));
                });
              }
            }}
          />
        </label>
        <small>Press Enter to insert a sparkline in the active cell.</small>
        <button
          onClick={() =>
            update((s) => ({
              ...s,
              cells: Object.fromEntries(
                Object.entries(s.cells).map(([k, v]) => [
                  k,
                  addresses(selection).includes(k) ? { ...v, spark: undefined } : v,
                ]),
              ),
            }))
          }
        >
          Remove sparkline
        </button>
      </section>
    </div>
  );
}
