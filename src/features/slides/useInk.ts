import { useEffect, useState } from 'react';
import { drawInk, readInk, inkCopy, type Ink, type Stroke } from './ink';
import { saveDeck, type Deck } from './model';
import { downloadFile } from '../../lib/storage';
export function useInk(deck: Deck) {
  const key = 'slides-ink-' + deck.id;
  const [ink, setInk] = useState<Ink>(() => {
    try {
      return readInk(localStorage.getItem(key) ?? '{}');
    } catch {
      return {};
    }
  });
  const [unsaved, setUnsaved] = useState(false);
  const [past, setPast] = useState<Ink[]>([]),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [saving, setSaving] = useState(false);
  const apply = (next: Ink) => {
    try {
      readInk(JSON.stringify(next));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invalid ink');
      return;
    }
    setPast((p) => [...p.slice(-9), ink]);
    setInk(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setError('');
      setUnsaved(false);
    } catch {
      setUnsaved(true);
      setError('Ink could not be saved locally. Save an annotated copy before exiting.');
    }
  };
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (unsaved || saving) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved, saving]);
  return {
    ink,
    unsaved,
    error,
    message,
    saving,
    canUndo: !!past.length,
    change: (id: string, strokes: Stroke[]) => apply({ ...ink, [id]: strokes }),
    undo: () => {
      const next = past[past.length - 1];
      if (!next) return;
      apply(next);
      setPast(past.slice(0, -1));
    },
    save: async () => {
      setSaving(true);
      setMessage('Saving annotated copy…');
      try {
        const copy = inkCopy(deck, ink, (strokes) => {
          const c = document.createElement('canvas');
          c.width = 1280;
          c.height = 720;
          try {
            drawInk(c.getContext('2d')!, strokes);
            return c.toDataURL('image/png');
          } finally {
            c.width = c.height = 0;
          }
        });
        const f = await saveDeck(copy);
        downloadFile(f);
        setError('');
        setUnsaved(false);
        setMessage('Annotated copy saved to All files. Original unchanged.');
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not save ink copy.');
        setMessage('');
      } finally {
        setSaving(false);
      }
    },
  };
}
