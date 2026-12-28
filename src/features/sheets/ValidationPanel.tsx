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
  const [kind, setKind] = useState<'number' | 'whole' | 'list' | 'date'>('number'),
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
            <option value="whole">Whole numbers</option>
            <option value="list">List</option>
            <option value="date">ISO date</option>
          </select>
        </label>
        {kind === 'number' || kind === 'whole' ? (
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
              const values = list.split(',').map((v) => v.trim());
              const numeric = kind === 'number' || kind === 'whole';
              if (
                numeric &&
                (!min ||
                  !max ||
                  !Number.isFinite(Number(min)) ||
                  !Number.isFinite(Number(max)) ||
                  Number(min) > Number(max))
              )
                throw new Error('Enter a minimum and maximum in ascending order.');
              if (kind === 'list' && (values.length > 100 || values.some((v) => !v)))
                throw new Error('Enter up to 100 nonempty choices.');
              if (sheet.rules.length >= 500 && !sheet.rules.some((r) => r.range === selection))
                throw new Error('A worksheet supports up to 500 rules.');

              update((s) => ({
                ...s,
                rules: [
                  ...s.rules.filter((r) => r.range !== selection),
                  {
                    range: selection,
                    kind: kind === 'whole' ? 'number' : kind,
                    ...(numeric
                      ? { min: Number(min), max: Number(max), whole: kind === 'whole' }
                      : {}),
                    ...(kind === 'list' ? { values } : {}),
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
            act(() => {
              if (sheet.conditions.length >= 500)
                throw new Error('A worksheet supports up to 500 color rules.');
              if (
                operator !== 'equal' &&
                (!threshold.trim() || !Number.isFinite(Number(threshold)))
              )
                throw new Error('Enter a number to compare.');
              update((s) => ({
                ...s,
                conditions: [
                  ...s.conditions,
                  {
                    range: selection,
                    operator,
                    value: operator === 'equal' ? threshold : String(Number(threshold)),
                    color,
                  },
                ],
              }));
            })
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
