import { useStudio } from './studio';
import { useState } from 'react';
export function Audit() {
  const { refs, s, e, k, v, panel, open } = useStudio();
  return (
    <>
      <code>
        {s.name}!{k} · {s.cells[k]?.input} = {String(v[k] ?? '')}
      </code>
      <p>Direct cell references and named ranges. Calculated addresses may be missing.</p>
      {refs.length ? (
        refs.slice(0, 100).map(({ sheet, range }, i) => (
          <button
            key={i}
            onClick={() => {
              e.setActive(sheet.id);
              e.select(range);
            }}
          >
            {sheet.name}!{range} · {String(e.values[sheet.id]?.[range.split(':')[0]] ?? '')}{' '}
            {range.includes(':') ? '(first value)' : ''}
          </button>
        ))
      ) : (
        <p>No direct matches.</p>
      )}
      <button onClick={() => open('')}>Remove highlights</button>
      {panel === 'Evaluate formula' && (
        <button onClick={() => e.recalculate()}>Re-evaluate workbook</button>
      )}
    </>
  );
}
export function Names() {
  const { b, s, r, e } = useStudio(),
    [name, set] = useState('');
  return (
    <>
      <label>
        Range name
        <input value={name} onChange={(v) => set(v.target.value)} />
      </label>
      <button
        onClick={() =>
          e.act(() => {
            if (
              !/^[A-Z_][A-Z0-9_]*$/i.test(name) ||
              /^[A-Z]+\d+$/i.test(name) ||
              b.names[name.toUpperCase()]
            )
              throw Error('Use a unique name such as Revenue.');
            e.change((b) => ({
              ...b,
              names: { ...b.names, [name.toUpperCase()]: { sheet: s.id, range: r } },
            }));
            set('');
          })
        }
      >
        Name {r}
      </button>
      {Object.entries(b.names).map(([n, item]) => (
        <div className="sh-cloud" key={n}>
          <button
            onClick={() => {
              e.setActive(item.sheet);
              e.select(item.range);
            }}
          >
            {n} · {item.range}
          </button>
          <button onClick={() => e.edit('=SUM(' + n + ')')}>Paste sum</button>
          <button
            onClick={() =>
              e.change((b) => ({
                ...b,
                names: Object.fromEntries(Object.entries(b.names).filter(([key]) => key !== n)),
              }))
            }
          >
            Remove
          </button>
        </div>
      ))}
    </>
  );
}
