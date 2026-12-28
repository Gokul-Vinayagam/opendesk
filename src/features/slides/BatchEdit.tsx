import { useRef, useState, useEffect } from 'react';
import type { Source, Changes } from './preserve';
import { scan } from './scan';
export default function BatchEdit({
  source,
  changes,
  slide,
  busy,
  apply,
  jump,
}: {
  source: Source;
  changes: Changes;
  slide: number;
  busy: boolean;
  apply: (next: Changes) => void;
  jump: (part: number, batch: number) => void;
}) {
  const [find, q] = useState(''),
    [replacement, r] = useState(''),
    [here, h] = useState(false),
    [exact, c] = useState(false);
  const [running, start] = useState(false),
    [issue, warn] = useState(''),
    [result, show] = useState<Awaited<ReturnType<typeof scan>>>(),
    [past, remember] = useState<{ before: Changes; after: Changes }>();
  const controller = useRef<AbortController>();
  useEffect(() => () => controller.current?.abort(), []);
  const preview = async () => {
    const task = new AbortController();
    controller.current = task;
    start(true);
    warn('');
    show(undefined);
    try {
      show(
        await scan(
          source,
          changes,
          { find, replacement, exact, part: here ? slide : undefined },
          task.signal,
        ),
      );
    } catch (e) {
      warn(
        task.signal.aborted
          ? 'Search stopped.'
          : e instanceof Error
            ? e.message
            : 'Unable to search this file.',
      );
    } finally {
      start(false);
    }
  };
  return (
    <details className="copy-batch">
      <summary>Find and replace</summary>
      <p>
        Matches inside editable cells or individual formatting runs. Review the changes before
        saving a copy.
      </p>
      <fieldset
        disabled={busy || running}
        onChange={() => {
          show(undefined);
          warn('');
        }}
      >
        <input
          placeholder="Find"
          aria-label="Find in Office file"
          maxLength={512}
          value={find}
          onChange={(e) => q(e.target.value)}
        />
        <input
          placeholder="Replace with"
          aria-label="Replace with"
          maxLength={2048}
          value={replacement}
          onChange={(e) => r(e.target.value)}
        />
        <label>
          <input type="checkbox" checked={exact} onChange={(e) => c(e.target.checked)} /> Match case
        </label>
        <label>
          <input type="checkbox" checked={here} onChange={(e) => h(e.target.checked)} /> Current
          part only
        </label>
        <button disabled={!find || find === replacement} onClick={() => void preview()}>
          Preview changes
        </button>
        {past?.after === changes && (
          <button
            onClick={() => {
              apply(past.before);
              remember(undefined);
              show(undefined);
            }}
          >
            Undo batch
          </button>
        )}
      </fieldset>
      {running && <button onClick={() => controller.current?.abort()}>Cancel search</button>}
      {issue && <p role="alert">{issue}</p>}
      {result?.original === changes && (
        <div aria-live="polite">
          {result.hits.length ? (
            <>
              <button
                className="primary-button"
                disabled={busy}
                onClick={() => {
                  remember({ before: changes, after: result.next });
                  apply(result.next);
                  show(undefined);
                }}
              >
                Apply replacements ({result.count})
              </button>{' '}
              Showing first {result.hits.length} affected entries
              {result.hits.map((item, i) => (
                <p key={i}>
                  <button onClick={() => jump(item.section, item.offset)}>{item.label}</button>{' '}
                  <del>{item.before.slice(0, 160)}</del> → {item.after.slice(0, 160)}
                </p>
              ))}
            </>
          ) : (
            'No changes found.'
          )}
        </div>
      )}
    </details>
  );
}
