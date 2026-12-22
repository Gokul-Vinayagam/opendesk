import { useCallback, useEffect, useRef, useState } from 'react';
import { getFile, type StoredFile } from '../../lib/storage';
import { saveBook, type Book } from './model';
import { readNative } from './validate';
export function useBook(id: string) {
  const [automatic, setAutomatic] = useState(true);
  const [value, setValue] = useState<Book>();
  const [status, setStatus] = useState('Opening…');
  const [error, setError] = useState('');
  const latest = useRef<Book>();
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
        const file = await saveBook(doc, original.current);
        original.current = file;
        saved.current = version;
        if (revision.current === version) {
          try {
            localStorage.removeItem('sheets-draft-' + id);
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
        if (!file) throw new Error('Workbook not found on this device.');
        let doc = { ...readNative(await file.blob.text()), id: file.id };
        try {
          const raw = localStorage.getItem('sheets-draft-' + id);
          if (raw) {
            const draft = JSON.parse(raw) as { doc: Book; time: number };
            if (draft.doc.id === id && draft.time >= file.updatedAt) {
              doc = { ...readNative(JSON.stringify(draft.doc)), id: file.id };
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
  const change = (update: (doc: Book) => Book) => {
    if (!latest.current) return;
    const doc = update(latest.current);
    if (doc === latest.current) return;
    latest.current = doc;
    revision.current++;
    setValue(doc);
    setStatus(automatic ? 'Saving…' : 'Unsaved changes');
    try {
      localStorage.setItem('sheets-draft-' + id, JSON.stringify({ doc, time: Date.now() }));
    } catch {
      /* Large drafts still save immediately to IndexedDB; the unload guard stays active. */
    }
    if (automatic) void flush();
  };
  const toggle = () => {
    setAutomatic(!automatic);
    if (!automatic) void flush();
  };
  return { automatic, toggle, value, latest, status, error, change, flush };
}
