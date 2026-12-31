import { canCompare } from './projectText';
import VersionText from './VersionText';
import Layouts, { type Layout } from './Layouts';
import TemplateCopy from './TemplateCopy';
import { useWords } from '../../lib/locale';
import { useState, useEffect } from 'react';
import { useLocation, useBlocker, useBeforeUnload } from 'react-router-dom';
import { usePair } from './usePair';
import { getFile, getSetting, putSetting, type FileInfo } from '../../lib/storage';
import { fileRoute } from '../../lib/fileRoute';
const message = 'Close the editors? Save changes in every tab first. Unsaved edits may be lost.';
export default function Split() {
  const t = useWords();
  const { state } = useLocation() as { state: { pair?: string[] } | null };
  const [pin, hold] = useState(''),
    [ratio, resize] = useState(50);
  const [list, set] = useState<FileInfo[]>([]),
    [open, tabs] = useState<FileInfo[]>([]),
    [active, focus] = useState(''),
    [dual, split] = useState(true),
    [error, say] = useState('');
  const [layout, remember] = useState<Layout>();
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
  usePair(state?.pair, set, tabs, focus, say);
  function restore(layout: Layout) {
    const restored = [...new Set(layout.ids)]
      .map((id) => list.find((f) => f.id === id))
      .filter((f): f is FileInfo => !!f);
    tabs(restored);
    focus(restored.some((f) => f.id === layout.active) ? layout.active : (restored[0]?.id ?? ''));
    split(layout.dual);
    hold(restored.some((f) => f.id === layout.pin) ? layout.pin! : '');
    resize(Math.max(25, Math.min(75, Number(layout.ratio) || 50)));
    say(restored.length === layout.ids.length ? '' : 'Some files are no longer available.');
  }
  if (window.self !== window.top) return <p>Open Split view in the main window.</p>;
  const first = open.find((f) => f.id === active);
  const other =
    open.find((f) => f.id === pin && f.id !== active) ??
    open[(open.findIndex((f) => f.id === active) + 1) % open.length];
  return (
    <>
      <p>
        Keep up to four editors open. Split pairs the selected tab with the next one. Save before
        closing or switching files inside a pane.
      </p>
      <Layouts
        restore={restore}
        layout={{ ids: open.map((f) => f.id), active, dual, pin, ratio }}
      />
      <TemplateCopy list={list} add={(f) => set((files) => [f, ...files])} />
      <div className="actions">
        {open.length > 0 ? (
          <button
            onClick={() => {
              const saved = { ids: open.map((o) => o.id), active, dual, pin, ratio };
              void putSetting('saved-split', JSON.stringify(saved))
                .then(() => {
                  remember(saved);
                  say('Tab layout saved. Save changes in each editor separately.');
                })
                .catch(() => say('Unable to save layout.'));
            }}
          >
            {t('Save tab layout')}
          </button>
        ) : (
          layout && (
            <button
              disabled={!list.length}
              onClick={() => {
                restore(layout);
              }}
            >
              {t('Reopen saved tabs')}
            </button>
          )
        )}
        <select
          aria-label={t('Open a file in a tab')}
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
            {dual ? t('Single pane') : t('Split panes')}
          </button>
        )}
        {dual && open.length > 1 && (
          <button
            onClick={() => {
              const partner =
                pin && pin !== active
                  ? pin
                  : open[(open.findIndex((f) => f.id === active) + 1) % open.length].id;
              hold(active);
              focus(partner);
              resize(100 - ratio);
            }}
          >
            {t('Swap panes')}
          </button>
        )}
        {open.length > 0 && (
          <button
            onClick={() => {
              if (!confirm(message)) return;
              const left = open.filter((x) => x.id !== active);
              if (pin === active) hold('');
              tabs(left);
              focus(left[0]?.id ?? '');
            }}
          >
            {t('Close selected tab')}
          </button>
        )}
      </div>
      {dual && open.length > 1 && (
        <div className="actions">
          <label>
            {t('Compare with')}
            <select value={pin} onChange={(e) => hold(e.target.value)}>
              <option value="">{t('Next tab')}</option>
              {open.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
          <label className="desk-ratio">
            {t('First pane width')} {ratio}%
            <input
              type="range"
              value={ratio}
              min={25}
              max={75}
              onChange={(e) => resize(Number(e.target.value))}
            />
          </label>
        </div>
      )}
      {dual &&
        open.length > 1 &&
        first &&
        other &&
        [first, other].every((f) => canCompare(f) || /\.ocr$/i.test(f.name)) && (
          <details key={first.id + ':' + other.id}>
            <summary>{t('Compare saved panes')}</summary>
            <p>
              Save both editors first. Compare {first.name} with {other.name}. Close and reopen the
              comparison to refresh.
            </p>
            <VersionText
              id={first.id}
              input={{
                name: other.name,
                size: other.size,
                arrayBuffer: async () => {
                  const file = await getFile(other.id);
                  if (!file || file.name !== other.name || file.size > 30000000)
                    throw Error('Check the second file again.');
                  return file.blob.arrayBuffer();
                },
              }}
            />
          </details>
        )}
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
      <div
        className={dual && open.length > 1 ? 'pair desk-panes' : ''}
        style={{ '--first': ratio + 'fr', '--second': 100 - ratio + 'fr' } as React.CSSProperties}
      >
        {open.map((f, i) => (
          <iframe
            key={f.id}
            title={f.name}
            hidden={
              active !== f.id &&
              (!dual ||
                (pin && pin !== active
                  ? f.id !== pin
                  : open[(i + open.length - 1) % open.length].id !== active))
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
