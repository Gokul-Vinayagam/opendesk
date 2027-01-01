import { useCallback, useEffect, useRef, useState } from 'react';
import { ChangedProject, getFile, type StoredFile } from '../../lib/storage';
import { announce, useLive } from './useLive';
import { combineLive, incoming } from './liveMerge';
import type { Native } from './combine';
import { journal, type Kind } from './journal';
export type Fork = { base: StoredFile; copy: StoredFile };
type Save<T> = (doc: T, previous?: StoredFile) => Promise<StoredFile>;
export function useProject<T extends Native>(
  id: string,
  kind: Kind,
  label: string,
  read: (raw: string) => T,
  save: Save<T>,
) {
  const [value, setValue] = useState<T>(),
    [error, setError] = useState(''),
    [status, setStatus] = useState('Opening…'),
    [fork, setFork] = useState<Fork>(),
    [auto, setAuto] = useState(true);
  const [log] = useState(() => journal(kind, id));
  const autoEnabled = useRef(true);
  const latest = useRef<T>(),
    original = useRef<StoredFile>(),
    base = useRef<StoredFile>();
  const revision = useRef(0),
    saved = useRef(0),
    queue = useRef(Promise.resolve()),
    alive = useRef(true);
  const live = useLive(
    id,
    read,
    useCallback(() => original.current, []),
    useCallback((doc: T, file: StoredFile) => {
      original.current = file;
      latest.current = doc;
      setValue(doc);
    }, []),
    useCallback(() => saved.current === revision.current, []),
  );
  const { enabled, editor, apply, toggle: stop } = live;
  const flush = useCallback(() => {
    queue.current = queue.current
      .catch(() => {})
      .then(async () => {
        for (let attempt = 0; ; attempt++) {
          const doc = latest.current,
            version = revision.current,
            previous = original.current;
          if (!doc || !previous || saved.current >= version) return;
          let file: StoredFile;
          try {
            file = await save({ ...doc, id: previous.id }, previous);
          } catch (e) {
            if (!(e instanceof ChangedProject)) throw e;
            if (
              enabled.current &&
              !base.current &&
              previous.size <= 8 * 1024 * 1024 &&
              attempt < 2
            ) {
              // Re-read the latest local keystrokes after all asynchronous reads.
              // Retry against the exact revision we merged, never an unconditional put.
              try {
                const remote = await getFile(previous.id);
                const [prior, other] = await Promise.all([
                  previous.blob.text().then(read),
                  incoming(previous, remote, read),
                ]);
                if (
                  remote &&
                  enabled.current &&
                  editor.current &&
                  !editor.current.busy &&
                  latest.current
                ) {
                  const combined = combineLive(prior, latest.current, other, read);
                  if (combined) {
                    apply(combined, remote);
                    log.write(combined, remote);
                    continue;
                  }
                }
              } catch {
                /* Preserve the local branch if validation or reconciliation fails. */
              }
            }
            if (enabled.current) stop(false);
            const nextId = crypto.randomUUID();
            const name = (doc.name.trim() || label).slice(0, 90) + ' (conflict copy)';
            file = await save({ ...doc, id: nextId, name });
            base.current = previous;
            // Pending keystrokes stay with this tab's branch, including after undo.
            const current = latest.current!;
            latest.current = {
              ...current,
              id: nextId,
              name: current.name === doc.name ? name : current.name,
            };
            if (alive.current) setValue(latest.current);
          }
          if (enabled.current && !base.current) announce(file.id, file.revision);
          original.current = file;
          saved.current = version;
          if (base.current && alive.current) setFork({ base: base.current, copy: file });
          if (revision.current === version) {
            log.clear();
            if (alive.current) {
              setStatus('Saved');
              setError('');
            }
          } else if (latest.current) log.write(latest.current, file);
          break;
        }
      });
    void queue.current.catch(() => {
      if (alive.current) {
        setStatus('Save failed');
        setError(
          'Could not save locally. Keep this tab open, download a backup, and free storage before retrying.',
        );
      }
    });
    return queue.current;
  }, [label, log, save, enabled, editor, apply, stop, read]);
  useEffect(() => {
    let active = true;
    alive.current = true;
    void getFile(id)
      .then(async (file) => {
        if (!file) throw Error(label + ' not found on this device.');
        const initial = read(await file.blob.text());
        if (!active) return;
        const draft = log.read(file, read);
        const doc = { ...(draft ?? initial), id: file.id };
        original.current = file;
        latest.current = doc;
        setValue(doc);
        setStatus(draft ? 'Recovered — Saving…' : 'Saved');
        if (draft) {
          revision.current++;
          void flush();
        }
      })
      .catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : 'Could not open the project.');
      });
    const hide = () => {
      void flush();
    };
    window.addEventListener('pagehide', hide);
    document.addEventListener('visibilitychange', hide);
    return () => {
      active = false;
      alive.current = false;
      void flush();
      window.removeEventListener('pagehide', hide);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [id, flush, read, label, log]);
  const change = (update: (doc: T) => T) => {
    const before = latest.current,
      file = original.current;
    if (!before || !file) return;
    const next = update(before);
    if (next === before) return;
    const doc = next.id === file.id ? next : { ...next, id: file.id };
    latest.current = doc;
    revision.current++;
    setValue(doc);
    setStatus(autoEnabled.current ? 'Saving…' : 'Unsaved changes');
    log.write(doc, file);
    if (autoEnabled.current) void flush();
  };
  const toggle = () => {
    autoEnabled.current = !autoEnabled.current;
    if (autoEnabled.current) void flush();
    setAuto(autoEnabled.current);
  };
  return {
    live: {
      ...live,
      device: {
        kind,
        read,
        current: () =>
          !base.current &&
          alive.current &&
          saved.current === revision.current &&
          editor.current &&
          !editor.current.busy
            ? latest.current
            : undefined,
        accept: (doc: T) => {
          if (!editor.current || !latest.current || base.current) throw Error('Editor closed.');
          editor.current.replace(doc);
          change(() => doc);
          if (!autoEnabled.current) void flush();
        },
        open: (source: T) => save({ ...source, id: crypto.randomUUID() }),
        file: () => original.current,
      },
    },
    value,
    latest,
    status,
    error,
    change,
    flush,
    fork,
    auto,
    automatic: auto,
    toggle,
    toggleAuto: toggle,
  };
}
