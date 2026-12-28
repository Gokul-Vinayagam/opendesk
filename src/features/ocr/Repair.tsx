import { repair } from './repairTools';
import { useState } from 'react';
export default function Repair({ rows, apply }: { rows: string[][]; apply: (v: string) => void }) {
  const [index, choose] = useState(1),
    [action, pick] = useState('join'),
    [last, remember] = useState(''),
    [error, say] = useState('');
  return (
    <details>
      <summary>Repair rows and columns</summary>
      <label>
        Correction
        <select value={action} onChange={(e) => pick(e.target.value)}>
          <option value="join">Join wrapped row with next row</option>
          <option value="remove">Remove row</option>
          <option value="merge">Merge adjacent columns</option>
          <option value="fill">Fill blank cells from above</option>
          <option value="delete">Delete column</option>
        </select>
      </label>
      <label>
        {['join', 'remove'].includes(action) ? 'Row number' : 'Column number'}
        <input
          type="number"
          min="1"
          value={index}
          onChange={(e) => choose(Number(e.target.value))}
        />
      </label>
      <button
        onClick={() => {
          try {
            const value = repair(rows, action, index - 1);
            remember(rows.map((r) => r.join('\t')).join('\n'));
            apply(value);
            say('');
          } catch (e) {
            say(e instanceof Error ? e.message : 'Choose another position.');
          }
        }}
      >
        Apply correction
      </button>
      <button
        disabled={!last}
        onClick={() => {
          apply(last);
          remember('');
          say('');
        }}
      >
        Undo correction
      </button>
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
