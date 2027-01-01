import { projectLimit } from './projectDelta';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getFile, type StoredFile } from '../../lib/storage';
import { incoming } from './liveMerge';
import type { Native } from './combine';

const topic = (id: string) => 'opendesk-live-v1:' + id;
export function announce(id: string, revision?: string) {
  try {
    const channel = new BroadcastChannel(topic(id));
    channel.postMessage(revision);
    channel.close();
  } catch {
    /* A notification must never invalidate a completed save. */
  }
}
export function useLive<T extends Native>(
  id: string,
  read: (raw: string) => T,
  current: () => StoredFile | undefined,
  adopt: (doc: T, file: StoredFile) => void,
  clean: () => boolean,
) {
  const enabled = useRef(false),
    [on, display] = useState(false),
    [updates, count] = useState(0),
    [error, warn] = useState(''),
    [waiting, pause] = useState(false);
  const editor = useRef<{ busy: boolean; replace: (v: T) => void }>();
  const register = useCallback((state: typeof editor.current) => {
    editor.current = state;
  }, []);
  const toggle = useCallback((active: boolean, reason = '') => {
    enabled.current = active;
    display(active);
    warn(reason);
    pause(false);
  }, []);
  const apply = useCallback(
    (doc: T, file: StoredFile) => {
      editor.current?.replace(doc);
      adopt(doc, file);
      count((n) => n + 1);
    },
    [adopt],
  );
  useEffect(() => {
    if (!on) return;
    let channel: BroadcastChannel;
    try {
      channel = new BroadcastChannel(topic(id));
    } catch {
      queueMicrotask(() => toggle(false, 'Live tabs is unavailable in this browser.'));
      return;
    }
    let disposed = false,
      pending = false,
      running = false,
      timer: number | undefined;
    const check = async () => {
      if (disposed || !enabled.current || running) return;
      const old = current();
      if (!old || old.id !== id) return;
      const ready = () => clean() && editor.current && !editor.current.busy;
      if (!ready()) {
        pause(true);
        timer = window.setTimeout(check, 350);
        return;
      }
      pending = false;
      running = true;
      try {
        const file = await getFile(id);
        if (old.size > projectLimit) throw Error('Live tabs supports files up to 24 MiB.');
        const next =
          file?.revision && file.revision === old.revision
            ? undefined
            : await incoming(old, file, read);
        if (disposed || !enabled.current) return;
        if (current() !== old || !ready()) pending = true;
        else if (next && file) apply(next, file);
        pause(pending);
      } catch (e) {
        if (!disposed && enabled.current)
          toggle(false, e instanceof Error ? e.message : 'Cannot refresh this file.');
      } finally {
        running = false;
        if (!disposed && pending) schedule();
      }
    };
    function schedule() {
      pending = true;
      window.clearTimeout(timer);
      if (!running) timer = window.setTimeout(check, 80);
    }
    channel.onmessage = (event) => {
      if (event.data !== current()?.revision) schedule();
    };
    window.addEventListener('focus', schedule);
    window.addEventListener('pageshow', schedule);
    schedule();
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      channel.close();
      window.removeEventListener('focus', schedule);
      window.removeEventListener('pageshow', schedule);
    };
  }, [on, current, clean, apply, id, read, toggle]);
  return { on, enabled, editor, register, updates, waiting, error, toggle, apply };
}
