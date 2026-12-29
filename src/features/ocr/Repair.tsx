import { useWords } from '../../lib/locale';
import { repair } from './repairTools';
import { useState } from 'react';
export default function Repair({ rows, apply }: { rows: string[][]; apply: (v: string) => void }) {
  const t = useWords();
  const [index, choose] = useState(1),
    [action, pick] = useState('join'),
    [last, remember] = useState(''),
    [error, say] = useState('');
  return (
    <details>
      <summary>{t('Repair rows and columns')}</summary>
      <label>
        Correction
        <select value={action} onChange={(e) => pick(e.target.value)}>
          <option value="wraps">Join all continuations by key column</option>
          <option value="join">Join wrapped row with next row</option>
          <option value="remove">Remove row</option>
          <option value="merge">Merge adjacent columns</option>
          <option value="fill">Fill blank cells from above</option>
          <option value="delete">Delete column</option>
        </select>
      </label>
      <label>
        {action === 'wraps'
          ? 'Key column number'
          : ['join', 'remove'].includes(action)
            ? 'Row number'
            : 'Column number'}
        <input
          type="number"
          min="1"
          value={index}
          onChange={(e) => choose(Number(e.target.value))}
        />
      </label>
      {action === 'wraps' && (
        <p>
          Row one is a header. Choose a column with a value for each new record. Rows with a blank
          key join the previous record until a blank line. Check the preview before export.
        </p>
      )}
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
        {t('Apply correction')}
      </button>
      <button
        disabled={!last}
        onClick={() => {
          apply(last);
          remember('');
          say('');
        }}
      >
        {t('Undo correction')}
      </button>
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
