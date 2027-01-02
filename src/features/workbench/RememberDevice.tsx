import { useState, useEffect } from 'react';
import { readLink, saveLink, refreshLink, type Remembered } from './deviceLinks';
import { useWords } from '../../lib/locale';
import type { Binding } from './deviceUpdate';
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
  const [saved, set] = useState<Remembered>(),
    [message, say] = useState(''),
    [busy, lock] = useState(false);
  const t = useWords();
  useEffect(() => {
    let live = true;
    void readLink(id)
      .then((entry) => {
        if (live) set(entry);
      })
      .catch(() => {
        if (live) say('This browser cannot remember links.');
      });
    return () => {
      live = false;
    };
  }, [id]);
  useEffect(() => {
    if (
      !saved?.linkId ||
      !binding ||
      saved.handle !== binding.handle ||
      saved.base === binding.base ||
      busy
    )
      return;
    let active = true;
    void refreshLink(saved, binding)
      .then((next) => {
        if (!active) return;
        if (next) set(next);
        else say('The remembered link changed elsewhere. Recheck it before saving the link again.');
      })
      .catch(() => {
        if (active) say('Could not refresh the remembered link. Update it before leaving.');
      });
    return () => {
      active = false;
    };
  }, [binding, saved, busy]);
  async function change(next?: Binding) {
    lock(true);
    try {
      set(await saveLink(id, next));
      if (!next) bind(undefined);
      say(next ? 'Link saved in this browser.' : 'Link forgotten.');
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
        This browser remembers the file handle and updates its fingerprint when the copies match.
        Reconnecting checks for changes. Automatic writes stay off until you start two-way sync.
      </p>
      {binding && (
        <button onClick={() => void change(binding)}>
          {saved ? 'Update remembered link' : t('Remember device link')}
        </button>
      )}
      {saved && (
        <>
          <p>{saved.handle.name}</p>
          {!saved.linkId && binding && (
            <p>Update this older link to remember future sync checkpoints.</p>
          )}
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
