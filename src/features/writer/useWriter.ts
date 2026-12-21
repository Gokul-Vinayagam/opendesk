import { useCallback, useEffect, useRef, useState } from 'react';
import { getFile, type StoredFile } from '../../lib/storage';
import { readWriter, saveWriter, type WriterDocument } from './model';
export function useWriter(id: string) {
  const [value, setValue] = useState<WriterDocument>();
  const [status, setStatus] = useState('Opening…');
  const [error, setError] = useState('');
  const [auto, setAuto] = useState(true);
  const latest = useRef<WriterDocument>();
  const original = useRef<StoredFile>();
  const revision = useRef(0);
  const saved = useRef(0);
  const queue = useRef(Promise.resolve());
  const alive = useRef(true);
  const flush = useCallback(() => {
    queue.current = queue.current
      .catch(() => {})
      .then(async () => {
        const doc = latest.current;
        const version = revision.current;
        if (!doc || saved.current >= version) return;
        const file = await saveWriter(doc, original.current);
        original.current = file;
        saved.current = version;
        if (revision.current === version) {
          try {
            localStorage.removeItem('writer-draft-' + id);
          } catch {
            /* IndexedDB is authoritative. */
          }
          if (alive.current) {
            setStatus('Saved');
            setError('');
          }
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
  }, [id]);
  useEffect(() => {
    alive.current = true;
    let active = true;
    void getFile(id)
      .then(async (file) => {
        if (!file) throw new Error('Writer document not found on this device.');
        let doc = { ...readWriter(await file.blob.text()), id: file.id };
        try {
          const raw = localStorage.getItem('writer-draft-' + id);
          if (raw) {
            const draft = JSON.parse(raw) as { doc: WriterDocument; time: number };
            if (draft.doc.id === id && draft.time >= file.updatedAt) {
              doc = { ...readWriter(JSON.stringify(draft.doc)), id: file.id };
              revision.current = 1;
            }
          }
        } catch {
          /* Ignore invalid recovery records. */
        }
        if (!active) return;
        original.current = file;
        latest.current = doc;
        setValue(doc);
        setStatus(revision.current ? 'Recovered — Saving…' : 'Saved');
        if (revision.current) void flush();
      })
      .catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : 'Could not open this document.');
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
  }, [id, flush]);
  const change = (update: (doc: WriterDocument) => WriterDocument) => {
    if (!latest.current) return;
    const doc = update(latest.current);
    latest.current = doc;
    revision.current++;
    setValue(doc);
    setStatus(auto ? 'Saving…' : 'Unsaved changes');
    try {
      localStorage.setItem('writer-draft-' + id, JSON.stringify({ doc, time: Date.now() }));
    } catch {
      /* Large drafts still save immediately to IndexedDB; the unload guard stays active. */
    }
    if (auto) void flush();
  };
  return {
    auto,
    toggleAuto: () => {
      if (!auto) void flush();
      setAuto(!auto);
    },
    value,
    latest,
    status,
    error,
    change,
    flush,
  };
}
