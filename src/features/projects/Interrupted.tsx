import { useState } from 'react';
import { Link } from 'react-router-dom';
import { prefix, parseEntry } from './journal';
import { useWords } from '../../lib/locale';
import { fileRoute } from '../../lib/fileRoute';
function list() {
  const all = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key?.startsWith(prefix)) continue;
    try {
      const raw = localStorage.getItem(key)!;
      const { doc, kind, time } = parseEntry(raw);
      all.push({ key, name: doc.name, time, kind, raw });
    } catch {
      /* Ignore malformed or removed entries. */
    }
  }
  return all.sort((a, b) => b.time - a.time);
}
export default function Interrupted() {
  const t = useWords(),
    [items, set] = useState<ReturnType<typeof list>>([]),
    [message, say] = useState(''),
    [saved, open] = useState(''),
    [busy, lock] = useState(false);
  function refresh() {
    try {
      set(list());
      say('');
    } catch {
      say('Cannot access local drafts.');
    }
  }
  async function run(item: (typeof items)[number], remove: boolean) {
    lock(true);
    say('');
    open('');
    try {
      const { key, raw } = item;
      if (localStorage.getItem(key) !== raw)
        throw Error('Draft already saved or changed. Refresh the list.');
      if (remove) {
        if (
          !confirm(
            'Delete this draft? Close the editor first. Saved projects will stay in All files.',
          )
        )
          return;
        localStorage.removeItem(key);
        refresh();
      } else {
        const { kind, doc } = parseEntry(raw);
        const { saveRecovered } = await import('./native');
        const f = await saveRecovered(kind, doc);
        open(fileRoute(f));
        say('Saved ' + f.name + '. Review the recovered copy before deleting the draft.');
      }
    } catch (e) {
      say(e instanceof Error ? e.message : 'Could not read this draft.');
    } finally {
      lock(false);
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open) refresh();
        else set([]);
      }}
    >
      <summary>{t('Interrupted drafts')}</summary>
      <p>
        Writer, Sheets and Slides keep small drafts here during edits. Check other open tabs before
        recovering. Opening a copy leaves the original unchanged.
      </p>
      <button disabled={busy} onClick={refresh}>
        Refresh drafts
      </button>
      {!items.length && <p>No pending drafts found.</p>}
      {items.map((item) => (
        <div key={item.key} className="item">
          <strong>{item.name}</strong> · {item.kind} · {new Date(item.time).toLocaleString()}
          <div className="actions">
            <button disabled={busy} onClick={() => void run(item, false)}>
              {t('Recover as copy')}
            </button>
            <button disabled={busy} onClick={() => void run(item, true)}>
              {t('Delete')}
            </button>
          </div>
        </div>
      ))}
      <p role="status">{message}</p>
      {saved && <Link to={saved}>{t('Open saved copy')}</Link>}
    </details>
  );
}
