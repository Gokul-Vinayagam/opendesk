import PreviewPane from './rich/Preview';
import { passage } from './rich/content';
import Snapshot from './rich/Snapshot';
import { useState } from 'react';
import { useWords } from '../../lib/locale';
import { combine, type Draft, type Edit } from './draft';
import { inverseEdit } from './undoDraft';
type Preview = {
  base: Draft;
  index: number;
  version: Draft;
  action?: ReturnType<typeof inverseEdit>;
  reason?: string;
};
export default function DraftHistory({
  data,
  author,
  apply,
  save,
}: {
  data: Draft;
  author: string;
  apply: (base: Draft, undo: Edit) => void;
  save: (text: string) => void;
}) {
  const t = useWords(),
    [query, find] = useState(''),
    [open, toggle] = useState(false),
    [selected, select] = useState(''),
    [preview, show] = useState<Preview>(),
    [status, say] = useState('');
  const matches = open
    ? data.edits
        .map((e, i) => ({ e, i }))
        .reverse()
        .filter(({ e }) => e.author.toLowerCase().includes(query.trim().toLowerCase()))
    : [];
  const chosen = matches.find(({ e }) => e.id === selected) ?? matches[0];
  function inspect() {
    if (!chosen) return;
    const index = chosen.i,
      version = combine(data.edits.slice(0, index + 1));
    say('');
    try {
      show({ base: data, index, version, action: inverseEdit(data, index, author) });
    } catch (err) {
      show({
        base: data,
        index,
        version,
        reason: err instanceof Error ? err.message : 'Cannot undo this edit.',
      });
    }
  }
  const fresh = preview && preview.base === data && chosen?.i === preview.index;
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>{t('Draft history')}</summary>
      {open && (
        <>
          <p>
            Review edits in merge order. Concurrent edits may appear in a different order on
            arrival. Display names are supplied by participants.
          </p>
          <label>
            Filter by author
            <input
              type="search"
              value={query}
              maxLength={40}
              onChange={(e) => {
                find(e.target.value);
                select('');
                show(undefined);
                say('');
              }}
            />
          </label>
          {chosen ? (
            <>
              <label>
                Draft edit
                <select
                  aria-label="Draft edit"
                  value={chosen.e.id}
                  onChange={(e) => {
                    select(e.target.value);
                    show(undefined);
                    say('');
                  }}
                >
                  {matches.map(({ e, i }) => (
                    <option key={e.id} value={e.id}>
                      {i + 1} · {e.author} · +{Array.from(e.text).length} −
                      {e.remove.reduce((n, r) => n + r[2], 0)}
                      {e.styles ? ' · Formatting' : ''}
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" onClick={inspect}>
                {t('Preview edit')}
              </button>
            </>
          ) : (
            <p>No matching edits.</p>
          )}
          {preview && !fresh && <p role="status">The draft changed. Preview the edit again.</p>}
          {preview && fresh && (
            <>
              <label>
                Text after edit {preview.index + 1}
                <textarea readOnly rows={5} value={preview.version.text} />
              </label>
              <button
                type="button"
                disabled={!preview.version.text}
                onClick={() => save(preview.version.text)}
              >
                Save version as a copy
              </button>
              {!!preview.version.styles.size && (
                <PreviewPane label="Version formatting" source={passage(preview.version)} />
              )}
              <Snapshot history data={preview.version} />
              {preview.action && (
                <>
                  <label>
                    Draft after undo
                    <textarea readOnly rows={5} value={preview.action.result} />
                  </label>
                  {(preview.action.undo.styles || data.styles.size > 0) && (
                    <PreviewPane
                      label="Formatting after undo"
                      source={passage(combine(data.edits, [preview.action.undo]))}
                    />
                  )}
                  <p>
                    Undo adds an edit for everyone in this room. The original edit stays in history.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      if (!preview.action) return;
                      try {
                        apply(preview.base, preview.action.undo);
                        show(undefined);
                        select('');
                        say('Undo added to the shared draft.');
                      } catch (err) {
                        say(err instanceof Error ? err.message : 'Preview the latest draft.');
                      }
                    }}
                  >
                    {t('Undo this edit')}
                  </button>
                </>
              )}
              {preview.reason && <p role="status">{preview.reason}</p>}
            </>
          )}
          {status && <p role="status">{status}</p>}
        </>
      )}
    </details>
  );
}
