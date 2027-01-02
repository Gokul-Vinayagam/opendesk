import Exchange from './Exchange';
import { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import { fileRoute } from '../../../lib/fileRoute';
import { useWords } from '../../../lib/locale';
import { begin, type Request } from './session';
const PagePair = lazy(() => import('./PagePair'));
type Session = Awaited<ReturnType<typeof begin>>;
export default function Panel(props: Request) {
  const t = useWords();
  const [request] = useState(props);
  const [session, show] = useState<Session>(),
    [saved, finish] = useState<Awaited<ReturnType<Session['commit']>>>();
  const [busy, lock] = useState(true),
    [error, say] = useState('');
  const task = useRef<AbortController>();
  const [chosen, pick] = useState(new Set<number>()),
    [pos, go] = useState(0),
    [query, filter] = useState(''),
    [flagged, limit] = useState(false),
    [draft, include] = useState(false),
    [only, limitToChosen] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    task.current = c;
    void begin(request, c.signal)
      .then((result) => {
        if (!c.signal.aborted) show(result);
      })
      .catch((e) => {
        if (!c.signal.aborted)
          say(e instanceof Error ? e.message : 'Could not open these versions.');
      })
      .finally(() => {
        if (!c.signal.aborted) lock(false);
      });
    return () => task.current?.abort();
  }, [request]);
  const list = useMemo(() => {
    const term = query.trim().toLowerCase();
    return (
      session?.preview.items.flatMap((v, i) =>
        (!only || chosen.has(i)) &&
        (!flagged || v.flags.length) &&
        (!term ||
          [v.where, v.before, v.after, ...v.flags].some((s) => s.toLowerCase().includes(term)))
          ? [i]
          : [],
      ) ?? []
    );
  }, [query, flagged, session, only, chosen]);
  async function save() {
    if (!session) return;
    lock(true);
    say('');
    const c = new AbortController();
    task.current = c;
    try {
      finish(
        await session.commit(
          [...chosen].sort((a, b) => a - b),
          draft,
          c.signal,
        ),
      );
    } catch (e) {
      say(e instanceof Error ? e.message : 'Cannot save. Review the files again.');
    } finally {
      lock(false);
    }
  }
  const maxPos = Math.max(list.length - 1, 0);
  const cursor = Math.min(pos, maxPos);
  const index = list[cursor],
    item = session?.preview.items[index];
  if (saved)
    return (
      <div className="actions">
        <span role="status">Saved a separate copy. Both sources are unchanged.</span>
        <Link target="_blank" rel="noopener" to={fileRoute(saved.copies[0])}>
          {saved.copies[0].name}
        </Link>
        {saved.room && (
          <Link
            target="_blank"
            rel="noopener"
            to={'/?tools=draft&room=' + encodeURIComponent(saved.room)}
          >
            {t('Open review draft')}
          </Link>
        )}
      </div>
    );
  return (
    <fieldset disabled={busy} style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
      <legend>{t('Review formatted changes')}</legend>
      {busy && <p role="status">{session ? 'Saving…' : 'Reading saved versions…'}</p>}
      {error && <p role="alert">{error}</p>}
      {session && (
        <>
          <p>{session.preview.note}</p>
          {!session.preview.items.length ? (
            <p role="status">No supported differences found. Other content may differ.</p>
          ) : (
            <>
              <label>
                {t('Filter changes')}
                <input
                  type="search"
                  maxLength={200}
                  value={query}
                  onChange={(e) => {
                    filter(e.target.value);
                    go(0);
                  }}
                />
              </label>
              {!session.preview.pages && (
                <label>
                  <input
                    type="checkbox"
                    checked={flagged}
                    onChange={(e) => {
                      limit(e.target.checked);
                      go(0);
                    }}
                  />{' '}
                  {t('Show flagged items only')}
                </label>
              )}
              <label>
                <input
                  type="checkbox"
                  checked={only}
                  onChange={(e) => {
                    limitToChosen(e.target.checked);
                    go(0);
                  }}
                />
                {t('Show selected items only')}
              </label>
              <p role="status">
                {list.length ? cursor + 1 : 0} / {list.length} · {chosen.size} selected across all
                filters
              </p>
              {item && (
                <>
                  <strong>
                    #{index + 1} · {item.where}
                  </strong>
                  {item.flags.length > 0 && !session.preview.pages && (
                    <p>Check {item.flags.join(', ')}</p>
                  )}
                  <div className="pair">
                    <label>
                      {t('Current')}
                      <textarea
                        aria-label={t('Current')}
                        rows={session.preview.pages ? 1 : 4}
                        readOnly
                        value={item.before}
                      />
                    </label>
                    <label>
                      {t('Incoming')}
                      <textarea
                        aria-label={t('Incoming')}
                        rows={session.preview.pages ? 1 : 4}
                        readOnly
                        value={item.after}
                      />
                    </label>
                  </div>
                  <label>
                    <input
                      type="checkbox"
                      checked={chosen.has(index)}
                      onChange={(e) => {
                        const next = new Set(chosen);
                        if (e.target.checked) next.add(index);
                        else next.delete(index);
                        pick(next);
                      }}
                    />{' '}
                    {t('Take incoming version')}
                  </label>
                  {session.preview.pages && (
                    <Suspense fallback={<p>Rendering…</p>}>
                      <PagePair
                        before={item.before}
                        after={item.after}
                        key={index}
                        pair={session.pair}
                        page={index + 1}
                      />
                    </Suspense>
                  )}
                  <div className="actions">
                    <button type="button" disabled={!cursor} onClick={() => go(cursor - 1)}>
                      {t('Previous item')}
                    </button>
                    <button
                      type="button"
                      disabled={cursor + 1 >= list.length}
                      onClick={() => go(cursor + 1)}
                    >
                      {t('Next item')}
                    </button>
                    <button type="button" onClick={() => pick(new Set([...chosen, ...list]))}>
                      {t('Select filtered items')}
                    </button>
                  </div>
                </>
              )}
              <Exchange
                chosen={chosen}
                pick={pick}
                match={session.match}
                size={session.preview.items.length}
              />
              <button type="button" onClick={() => pick(new Set())}>
                {t('Clear all choices')}
              </button>
              <p>
                <label>
                  <input
                    type="checkbox"
                    checked={draft}
                    onChange={(e) => include(e.target.checked)}
                  />{' '}
                  {t('Create local review draft with excerpts')}
                </label>
              </p>
              <button
                className="main"
                type="button"
                disabled={!chosen.size}
                onClick={() => void save()}
              >
                {t('Save formatted copy')}
              </button>
            </>
          )}
        </>
      )}
    </fieldset>
  );
}
