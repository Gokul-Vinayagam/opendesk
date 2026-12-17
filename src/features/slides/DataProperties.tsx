import type { Item } from './model';
export default function DataProperties({
  object,
  update,
}: {
  object: Item;
  update: (p: Partial<Item>) => void;
}) {
  const rows = object.rows ?? [
    ['Category', 'Value'],
    ['Example', '10'],
  ];
  return (
    <section aria-label="Object data">
      <h4>{object.kind === 'table' ? 'Table cells' : 'Chart data'}</h4>
      {object.kind === 'chart' && (
        <label>
          Chart type
          <select
            aria-label="Chart type"
            value={object.chartKind ?? 'column'}
            onChange={(e) => update({ chartKind: e.target.value as Item['chartKind'] })}
          >
            <option value="column">Column</option>
            <option value="line">Line</option>
            <option value="pie">Pie (first series)</option>
          </select>
        </label>
      )}
      <p>
        {object.kind === 'chart'
          ? 'First row: series names. First column: category labels. Enter numbers in remaining cells.'
          : 'Edit cells below. Text wraps within each cell.'}
      </p>
      <div className="slide-data-grid">
        <table>
          <tbody>
            {rows.map((row, r) => (
              <tr key={r}>
                {row.map((cell, c) => (
                  <td key={c}>
                    <input
                      aria-label={`Data row ${r + 1} column ${c + 1}`}
                      maxLength={2000}
                      value={cell}
                      onChange={(e) =>
                        update({
                          rows: rows.map((row, i) =>
                            i === r ? row.map((v, j) => (j === c ? e.target.value : v)) : row,
                          ),
                        })
                      }
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="slide-tools">
        <button
          disabled={rows.length >= 40}
          onClick={() => update({ rows: [...rows, rows[0].map(() => '')] })}
        >
          Add data row
        </button>
        <button disabled={rows.length <= 1} onClick={() => update({ rows: rows.slice(0, -1) })}>
          Remove last row
        </button>
        <button
          disabled={rows[0].length >= 12}
          onClick={() => update({ rows: rows.map((row) => [...row, '']) })}
        >
          Add data column
        </button>
        <button
          disabled={rows[0].length <= 1}
          onClick={() => update({ rows: rows.map((row) => row.slice(0, -1)) })}
        >
          Remove last column
        </button>
      </div>
    </section>
  );
}
