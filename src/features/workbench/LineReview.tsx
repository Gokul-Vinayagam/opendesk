import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { importFiles } from '../../lib/storage';
import { useWords } from '../../lib/locale';
import { lineChanges, mergedLines } from './lineChanges';
export default function LineReview({ local, device }: { local: string[]; device: string[] }) {
  const t = useWords(),
    [open, toggle] = useState(false),
    [pick, choose] = useState(new Set<number>()),
    [index, go] = useState(0),
    [saved, link] = useState(''),
    [status, say] = useState(''),
    [busy, lock] = useState(false);
  const changes = useMemo(() => (open ? lineChanges(local, device) : []), [local, device, open]);
  const current = changes[index];
  function select(next: Set<number>) {
    choose(next);
    link('');
    say('');
  }
  async function save() {
    lock(true);
    try {
      const [f] = await importFiles([
        new File([mergedLines(local, changes, pick)], 'Reviewed changes.txt', {
          type: 'text/plain',
        }),
      ]);
      link(f.id);
    } catch {
      say('Could not save the text copy. Check available space.');
    } finally {
      lock(false);
    }
  }
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>{t('Review changed lines')}</summary>
      {current && (
        <fieldset disabled={busy}>
          <p>
            Start with the workspace version. Choose which changes to bring in. Repeated lines may
            be grouped together. This saves extracted plain text only, without the original layout,
            images or formatting.
          </p>
          <p role="status">
            Change {index + 1} of {changes.length} · {pick.size} incoming selected
          </p>
          <label>
            Workspace from line {current.left + 1}
            <textarea readOnly rows={5} value={current.before.join('\n')} placeholder="No lines" />
          </label>
          <label>
            Other version from line {current.right + 1}
            <textarea readOnly rows={5} value={current.after.join('\n')} placeholder="No lines" />
          </label>
          <label>
            <input
              type="checkbox"
              checked={pick.has(index)}
              onChange={(e) => {
                const n = new Set(pick);
                if (e.target.checked) n.add(index);
                else n.delete(index);
                select(n);
              }}
            />
            Use this incoming change
          </label>
          <button type="button" disabled={!index} onClick={() => go(index - 1)}>
            Previous change
          </button>
          <button
            type="button"
            disabled={index + 1 >= changes.length}
            onClick={() => go(index + 1)}
          >
            Next change
          </button>
          <button type="button" onClick={() => select(new Set(changes.keys()))}>
            Use all incoming changes
          </button>
          <button type="button" onClick={() => select(new Set())}>
            Keep all workspace lines
          </button>
          <details>
            <summary>Preview merged text</summary>
            <textarea
              aria-label="Merged text"
              rows={8}
              readOnly
              value={mergedLines(local, changes, pick)}
            />
          </details>
          <button type="button" onClick={() => void save()}>
            {t('Save merged text copy')}
          </button>
          {saved && <Link to={'/writer/?source=' + saved}>Open merged copy</Link>}
          {status && <p role="alert">{status}</p>}
        </fieldset>
      )}
    </details>
  );
}
