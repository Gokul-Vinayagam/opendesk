import { useState } from 'react';
import { rangeOf, type Sheet } from './model';
export default function ValidationPanel({
  sheet,
  selection,
  update,
  act,
}: {
  sheet: Sheet;
  selection: string;
  update: (fn: (s: Sheet) => Sheet) => void;
  act: (fn: () => void) => void;
}) {
  const [kind, setKind] = useState<'number' | 'list' | 'date'>('number'),
    [min, setMin] = useState('0'),
    [max, setMax] = useState('100'),
    [list, setList] = useState('Yes,No'),
    [operator, setOperator] = useState<'greater' | 'less' | 'equal'>('greater'),
    [threshold, setThreshold] = useState('0'),
    [color, setColor] = useState('#dceee4');
  return (
    <>
      <section>
        <h3>Data validation</h3>
        <label>
          Validation type
          <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            <option value="number">Number range</option>
            <option value="list">List</option>
            <option value="date">ISO date</option>
          </select>
        </label>
        {kind === 'number' ? (
          <>
            <label>
              Minimum
              <input type="number" value={min} onChange={(e) => setMin(e.target.value)} />
            </label>
            <label>
              Maximum
              <input type="number" value={max} onChange={(e) => setMax(e.target.value)} />
            </label>
          </>
        ) : kind === 'list' ? (
          <label>
            Allowed values (comma separated)
            <input value={list} onChange={(e) => setList(e.target.value)} />
          </label>
        ) : (
          <p>Dates use YYYY-MM-DD.</p>
        )}
        <button
          onClick={() =>
            act(() => {
              rangeOf(selection);
              if (Number(min) > Number(max)) throw new Error('Minimum must not exceed maximum.');
              update((s) => ({
                ...s,
                rules: [
                  ...s.rules.filter((r) => r.range !== selection),
                  {
                    range: selection,
                    kind,
                    min: Number(min),
                    max: Number(max),
                    values: list.split(',').map((v) => v.trim()),
                  },
                ],
              }));
            })
          }
        >
          Validate selection
        </button>
        <button
          onClick={() =>
            update((s) => ({ ...s, rules: s.rules.filter((r) => r.range !== selection) }))
          }
        >
          Remove validation
        </button>
        <p>{sheet.rules.length} validation rule(s)</p>
      </section>
      <section>
        <h3>Conditional formatting</h3>
        <label>
          Condition
          <select value={operator} onChange={(e) => setOperator(e.target.value as typeof operator)}>
            <option value="greater">Greater than</option>
            <option value="less">Less than</option>
            <option value="equal">Equals</option>
          </select>
        </label>
        <label>
          Compare value
          <input value={threshold} onChange={(e) => setThreshold(e.target.value)} />
        </label>
        <label>
          Condition color
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
        </label>
        <button
          onClick={() =>
            update((s) => ({
              ...s,
              conditions: [
                ...s.conditions,
                { range: selection, operator, value: threshold, color },
              ],
            }))
          }
        >
          Add condition
        </button>
        <button
          onClick={() =>
            update((s) => ({ ...s, conditions: s.conditions.filter((r) => r.range !== selection) }))
          }
        >
          Clear conditions
        </button>
      </section>
    </>
  );
}
