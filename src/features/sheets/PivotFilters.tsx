import type { PivotSpec } from './pivotMetrics';
export default function PivotFilters({
  value,
  set,
}: {
  value: NonNullable<PivotSpec['where']>;
  set: (filters: NonNullable<PivotSpec['where']>) => void;
}) {
  return (
    <details>
      <summary>Report filters ({value.length})</summary>
      <p>Only include rows that match every rule. Use column letters from the source.</p>
      {value.map((rule, i) => {
        const update = (patch: Partial<typeof rule>) =>
          set(value.map((v, j) => (i === j ? { ...v, ...patch } : v)));
        return (
          <fieldset key={i}>
            <legend>Filter {i + 1}</legend>
            <label>
              Source column
              <input
                value={rule.column}
                maxLength={3}
                onChange={(e) => update({ column: e.target.value.toUpperCase() })}
              />
            </label>
            <label>
              Condition
              <select value={rule.op} onChange={(e) => update({ op: e.target.value })}>
                {[
                  'equals',
                  'excludes',
                  'contains',
                  'at least',
                  'at most',
                  'blank',
                  'not blank',
                ].map((op) => (
                  <option key={op}>{op}</option>
                ))}
              </select>
            </label>
            {!rule.op.includes('blank') && (
              <label>
                Compare with
                <input
                  maxLength={200}
                  value={rule.query}
                  onChange={(e) => update({ query: e.target.value })}
                />
              </label>
            )}
            <button onClick={() => set(value.filter((_, j) => j !== i))}>
              Remove filter {i + 1}
            </button>
          </fieldset>
        );
      })}
      <button
        disabled={value.length >= 8}
        onClick={() => set([...value, { column: 'A', op: 'equals', query: '' }])}
      >
        Add report filter
      </button>
    </details>
  );
}
