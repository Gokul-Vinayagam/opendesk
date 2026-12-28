import { useState, useEffect } from 'react';
import { useBlocker, useBeforeUnload } from 'react-router-dom';
import { getSetting, putSetting, listCards, type FileInfo } from '../../lib/storage';
import { fileRoute } from '../../lib/fileRoute';
const message = 'Close the editors? Save changes in every tab first. Unsaved edits may be lost.';
export default function Split() {
  const [list, set] = useState<FileInfo[]>([]),
    [open, tabs] = useState<FileInfo[]>([]),
    [active, focus] = useState(''),
    [dual, split] = useState(true),
    [error, say] = useState('');
  const [layout, remember] = useState<{ ids: string[]; active: string; dual: boolean }>();
  useEffect(() => {
    void getSetting('saved-split')
      .then((raw) => {
        if (!raw) return;
        const group = JSON.parse(raw);
        if (Array.isArray(group.ids) && group.ids.length <= 4) remember(group);
      })
      .catch(() => say('Could not read saved tabs.'));
  }, []);
  const blocker = useBlocker(!!open.length);
  useEffect(() => {
    if (blocker.state === 'blocked') {
      if (confirm(message)) blocker.proceed();
      else blocker.reset();
    }
  }, [blocker]);
  useBeforeUnload((e) => {
    if (open.length) {
      e.preventDefault();
      e.returnValue = true;
    }
  });
  useEffect(() => {
    void listCards()
      .then(set)
      .catch(() => say('Unable to read workspace.'));
  }, []);
  if (window.self !== window.top) return <p>Open Split view in the main window.</p>;
  return (
    <>
      <p>
        Keep up to four editors open. Split pairs the selected tab with the next one. Save before
        closing or switching files inside a pane.
      </p>
      <div className="actions">
        {open.length > 0 ? (
          <button
            onClick={() => {
              const saved = { ids: open.map((o) => o.id), active, dual };
              void putSetting('saved-split', JSON.stringify(saved))
                .then(() => {
                  remember(saved);
                  say('Tab layout saved. Save changes in each editor separately.');
                })
                .catch(() => say('Unable to save layout.'));
            }}
          >
            Save tab layout
          </button>
        ) : (
          layout && (
            <button
              disabled={!list.length}
              onClick={() => {
                const restored = [...new Set(layout.ids)]
                  .map((id) => list.find((f) => f.id === id))
                  .filter((f): f is FileInfo => !!f);
                tabs(restored);
                focus(
                  restored.some((f) => f.id === layout.active)
                    ? layout.active
                    : (restored[0]?.id ?? ''),
                );
                split(layout.dual);
                say(
                  restored.length === layout.ids.length
                    ? ''
                    : 'Some files are no longer available.',
                );
              }}
            >
              Reopen saved tabs
            </button>
          )
        )}
        <select
          aria-label="Open a file in a tab"
          disabled={open.length >= 4}
          value=""
          onChange={(e) => {
            const f = list.find((x) => x.id === e.target.value);
            if (f) {
              tabs([...open, f]);
              focus(f.id);
            }
          }}
        >
          <option value="">Add a file…</option>
          {list
            .filter((f) => !open.some((t) => t.id === f.id))
            .map((f) => (
              <option value={f.id} key={f.id}>
                {f.name}
              </option>
            ))}
        </select>
        {open.length > 1 && (
          <button aria-pressed={dual} onClick={() => split(!dual)}>
            {dual ? 'Single pane' : 'Split panes'}
          </button>
        )}
        {open.length > 0 && (
          <button
            onClick={() => {
              if (!confirm(message)) return;
              const left = open.filter((x) => x.id !== active);
              tabs(left);
              focus(left[0]?.id ?? '');
            }}
          >
            Close selected tab
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        {open.map((f) => (
          <button
            key={f.id}
            className={active === f.id ? 'main' : ''}
            aria-pressed={active === f.id}
            onClick={() => focus(f.id)}
          >
            {f.name}
          </button>
        ))}
      </div>
      <div className={dual && open.length > 1 ? 'pair' : ''}>
        {open.map((f, i) => (
          <iframe
            key={f.id}
            title={f.name}
            hidden={
              active !== f.id && (!dual || open[(i + open.length - 1) % open.length].id !== active)
            }
            style={{
              width: '100%',
              height: '74dvh',
              border: '1px solid var(--rim)',
              borderRadius: 10,
              order: active === f.id ? 0 : 1,
            }}
            src={import.meta.env.BASE_URL + fileRoute(f).slice(1)}
          />
        ))}
      </div>
    </>
  );
}
