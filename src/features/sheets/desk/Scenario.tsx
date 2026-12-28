import { useState } from 'react';
import { useStudio } from './studio';
import { sheetTask } from '../client';
import type { Trial } from './trials';
export function Scenario() {
  const { e, b, s, k, put, panel } = useStudio(),
    goal = panel === 'Goal seek';
  const [source, set] = useState(k),
    [output, watch] = useState(''),
    [list, type] = useState(goal ? '100,0,1000' : '10,20,30'),
    [results, show] = useState<[string, string][]>([]);
  const trial: Trial = { sheet: s.id, source, output, list, goal };
  return (
    <>
      <p>
        {goal
          ? 'Find an input for a continuous formula by narrowing a bracket around the target.'
          : 'Compare up to 10 inputs without changing the sheet.'}{' '}
        Select an outcome to apply its input.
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
        {goal ? 'Target, lower bound, upper bound' : 'Trial numbers'}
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
          e.run(async (signal) =>
            show(await sheetTask<[string, string][]>({ mode: 'trial', book: b, trial }, signal)),
          )
        }
      >
        {goal ? 'Find input' : 'Compare scenarios'}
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
