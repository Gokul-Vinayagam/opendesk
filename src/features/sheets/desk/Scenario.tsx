import { useState } from 'react';
import { useStudio } from './studio';
import { rangeOf, type Results } from '../model';
import { sheetTask } from '../client';
import { setCells } from '../operations';
export function Scenario() {
  const { e, b, s, k, put } = useStudio();
  const [source, set] = useState(k),
    [output, watch] = useState(''),
    [list, type] = useState('10,20,30'),
    [results, show] = useState<[string, string][]>([]);
  return (
    <>
      <p>
        Compare up to 10 inputs without changing the sheet. Select an outcome to apply its input.
      </p>
      <label>
        Input cell
        <input
          value={source}
          onChange={(v) => {
            set(v.target.value.toUpperCase());
            show([]);
          }}
        />
      </label>
      <label>
        Formula cell
        <input
          value={output}
          onChange={(v) => {
            watch(v.target.value.toUpperCase());
            show([]);
          }}
        />
      </label>
      <label>
        Trial numbers
        <input
          value={list}
          onChange={(v) => {
            type(v.target.value);
            show([]);
          }}
        />
      </label>
      <button
        onClick={() =>
          e.run(async (signal) => {
            rangeOf(source);
            rangeOf(output);
            if (
              !s.cells[output]?.input.startsWith('=') ||
              s.cells[source]?.input.startsWith('=') ||
              source.includes(':')
            )
              throw Error('Choose a single input value and an existing formula.');
            const trials = list.split(',').map((t) => t.trim());
            if (trials.length > 10 || trials.some((x) => !x || !Number.isFinite(+x)))
              throw Error('Enter 1–10 numbers separated by commas.');
            const data: [string, string][] = [];
            for (const x of trials) {
              const book = {
                ...b,
                sheets: b.sheets.map((t) => (t === s ? setCells(t, { [source]: x }) : t)),
              };
              const { values } = await sheetTask<{ values: Results }>(
                { mode: 'calculate', book },
                signal,
              );
              data.push([x, String(values[s.id][output])]);
            }
            show(data);
          })
        }
      >
        Compare scenarios
      </button>
      {results.map(([x, y], i) => (
        <button
          key={i}
          onClick={() => {
            put(x, source);
            show([]);
          }}
        >
          {source} = {x} · {output} = {y}
        </button>
      ))}
    </>
  );
}
