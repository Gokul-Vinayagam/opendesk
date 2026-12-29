import { useState, useEffect } from 'react';
import { getSetting, updateSetting } from '../../lib/storage';
import { useWords } from '../../lib/locale';
export type Layout = { ids: string[]; active: string; dual: boolean; pin?: string; ratio?: number };
type Entry = { name: string; layout: Layout };
const storage = 'editor-layouts-v1';
function read(raw?: string): Entry[] {
  const entries = JSON.parse(raw ?? '[]') as Entry[];
  if (
    !Array.isArray(entries) ||
    !entries.every(
      (v) =>
        typeof v?.name === 'string' && Array.isArray(v.layout?.ids) && v.layout.ids.length <= 4,
    )
  )
    throw Error('Cannot read saved layouts.');
  return entries;
}
export default function Layouts({
  layout,
  restore,
}: {
  layout: Layout;
  restore: (value: Layout) => void;
}) {
  const [entries, list] = useState<Entry[]>([]),
    [name, type] = useState(''),
    [status, say] = useState('');
  const t = useWords();
  useEffect(() => {
    void getSetting(storage)
      .then((s) => list(read(s)))
      .catch(() => say('Cannot read layouts.'));
  }, []);
  async function change(key: string, remove = false, replace = false) {
    try {
      const next = await updateSetting(storage, (raw) => {
        const items = read(raw).filter((v) => v.name !== key);
        if (!remove) {
          if (!replace && items.length !== read(raw).length)
            throw Error('That name is in use. Choose another name.');
          if (items.length >= 12) throw Error('Remove an old layout before adding another.');
          items.unshift({ name: key, layout });
        }
        return JSON.stringify(items);
      });
      list(read(next));
      say(remove ? 'Removed.' : 'Saved.');
      type('');
    } catch (e) {
      say(e instanceof Error ? e.message : 'Could not update layouts.');
    }
  }
  return (
    <details>
      <summary>
        {t('Named layouts')} ({entries.length}/12)
      </summary>
      {layout.ids.length ? (
        <>
          <label>
            {t('Layout name')}
            <input value={name} maxLength={48} onChange={(e) => type(e.target.value)} />
          </label>
          <button disabled={!name.trim()} onClick={() => void change(name.trim())}>
            {t('Save layout')}
          </button>
          <p>Close all editor tabs before opening a different layout.</p>
        </>
      ) : null}
      {entries.map((v) => (
        <div className="actions" key={v.name}>
          <button disabled={!!layout.ids.length} onClick={() => restore(v.layout)}>
            {v.name} · {v.layout.ids.length}
          </button>
          {!!layout.ids.length && (
            <button
              aria-label={t('Update layout') + ' ' + v.name}
              onClick={() => {
                if (confirm('Replace the saved arrangement for ' + v.name + ' with the open tabs?'))
                  void change(v.name, false, true);
              }}
            >
              {t('Update layout')}
            </button>
          )}
          <button
            aria-label={t('Delete') + ' ' + v.name}
            onClick={() => {
              if (confirm('Remove this layout? Files will be kept.')) void change(v.name, true);
            }}
          >
            {t('Delete')}
          </button>
        </div>
      ))}
      <p role="status">{status}</p>
    </details>
  );
}
