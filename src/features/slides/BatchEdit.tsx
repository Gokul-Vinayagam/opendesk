import { selectChanges } from './selection';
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
    [join, connect] = useState(false),
    [whole, words] = useState(false),
    [exact, c] = useState(false);
  const [running, start] = useState(false),
    [issue, warn] = useState(''),
    [result, show] = useState<Awaited<ReturnType<typeof scan>>>(),
    [past, remember] = useState<{ before: Changes; after: Changes }>();
  const [page, move] = useState(0),
    [excluded, skip] = useState(new Set<number>());
  const controller = useRef<AbortController>();
  useEffect(() => () => controller.current?.abort(), []);
  const preview = async () => {
    const task = new AbortController();
    controller.current = task;
    start(true);
    move(0);
    skip(new Set());
    warn('');
    show(undefined);
    try {
      show(
        await scan(
          source,
          changes,
          { find, replacement, exact, join, whole, part: here ? slide : undefined },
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
  const count = result
    ? result.count - [...excluded].reduce((n, i) => n + result.hits[i].count, 0)
    : 0;
  return (
    <details className="copy-batch">
      <summary>Find and replace</summary>
      <p>
        Review the changes before saving a copy. Each preview entry can be included or excluded.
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
          <input type="checkbox" checked={whole} onChange={(e) => words(e.target.checked)} />
          Whole words only
        </label>
        {source.format !== 'xlsx' && (
          <>
            <label>
              <input type="checkbox" checked={join} onChange={(e) => connect(e.target.checked)} />
              Match across formatting changes
            </label>
            {join && (
              <small>
                Search adjacent styles within a paragraph. New text uses the first matched style.
                Each connected group is reviewed together.
              </small>
            )}
          </>
        )}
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
                disabled={busy || !count}
                onClick={() => {
                  const next = selectChanges(result, excluded);
                  remember({ before: changes, after: next });
                  apply(next);
                  show(undefined);
                }}
              >
                Apply replacements ({count})
              </button>{' '}
              {result.hits.length} affected entries
              <button disabled={!page} onClick={() => move(page - 1)}>
                Previous matches
              </button>{' '}
              {page + 1} / {Math.ceil(result.hits.length / 25)}{' '}
              <button
                disabled={(page + 1) * 25 >= result.hits.length}
                onClick={() => move(page + 1)}
              >
                Next matches
              </button>
              <button onClick={() => skip(new Set())}>Include all</button>
              <button onClick={() => skip(new Set(result.hits.keys()))}>Exclude all</button>
              {result.hits.slice(page * 25, page * 25 + 25).map((item, i) => (
                <div className="copy-match" key={page * 25 + i}>
                  <input
                    aria-label={'Include ' + item.label}
                    type="checkbox"
                    checked={!excluded.has(page * 25 + i)}
                    onChange={(e) => {
                      const set = new Set(excluded);
                      if (e.target.checked) set.delete(page * 25 + i);
                      else set.add(page * 25 + i);
                      skip(set);
                    }}
                  />
                  <button onClick={() => jump(item.section, item.offset)}>{item.label}</button>{' '}
                  <del>{item.before.slice(0, 160)}</del> → {item.after.slice(0, 160)}
                  {Math.max(item.before.length, item.after.length) > 160 && (
                    <details>
                      <summary>Compare full text</summary>
                      <del>{item.before}</del>
                      <hr />
                      <ins>{item.after}</ins>
                    </details>
                  )}
                </div>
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
