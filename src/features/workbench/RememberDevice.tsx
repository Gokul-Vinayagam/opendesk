import { useState, useEffect } from 'react';
import { openDB, type DBSchema } from 'idb';
import { useWords } from '../../lib/locale';
import type { Binding } from './deviceUpdate';
interface Links extends DBSchema {
  device: { key: string; value: Binding };
}
async function store() {
  return openDB<Links>('opendesk-local-links', 1, {
    upgrade(db) {
      db.createObjectStore('device');
    },
  });
}
type PermissionHandle = FileSystemFileHandle & {
  requestPermission?: (mode: { mode: 'readwrite' }) => Promise<PermissionState>;
};
export default function RememberDevice({
  id,
  binding,
  bind,
}: {
  id: string;
  binding?: Binding;
  bind: (b?: Binding) => void;
}) {
  const [saved, set] = useState<Binding>(),
    [message, say] = useState(''),
    [busy, lock] = useState(false);
  const t = useWords();
  useEffect(() => {
    let live = true;
    void store()
      .then(async (db) => {
        try {
          const entry = await db.get('device', id);
          if (live) set(entry);
        } finally {
          db.close();
        }
      })
      .catch(() => {
        if (live) say('This browser cannot remember links.');
      });
    return () => {
      live = false;
    };
  }, [id]);
  async function change(next?: Binding) {
    lock(true);
    try {
      const db = await store();
      try {
        if (next) await db.put('device', next, id);
        else await db.delete('device', id);
        set(next);
        if (!next) bind(undefined);
        say(next ? 'Link saved in this browser.' : 'Link forgotten.');
      } finally {
        db.close();
      }
    } catch {
      say('Cannot store this file link. You can still work in this session.');
    } finally {
      lock(false);
    }
  }
  async function reconnect() {
    if (!saved) return;
    lock(true);
    try {
      const file = saved.handle as PermissionHandle;
      if (
        file.requestPermission &&
        (await file.requestPermission({ mode: 'readwrite' })) !== 'granted'
      )
        throw Error();
      await file.getFile();
      bind(saved);
      say('Reconnected. Review changes below before writing.');
    } catch {
      say('Access denied or the file moved. Check browser permissions or save a new copy.');
    } finally {
      lock(false);
    }
  }
  if (!saved && !binding && !message) return null;
  return (
    <fieldset disabled={busy}>
      <legend>Device link</legend>
      <p>
        Only this browser remembers the file handle and last verified fingerprint. Reconnecting
        checks for changes. Automatic writes stay off until you start two-way sync.
      </p>
      {binding && (
        <button onClick={() => void change(binding)}>
          {saved ? 'Update remembered link' : t('Remember device link')}
        </button>
      )}
      {saved && (
        <>
          <p>{saved.handle.name}</p>
          {!binding && (
            <button onClick={() => void reconnect()}>{t('Reconnect device file')}</button>
          )}
          <button onClick={() => void change()}>Forget link</button>
        </>
      )}
      <p role="status">{message}</p>
    </fieldset>
  );
}
