import { useEffect } from 'react';
import { listCards, type FileInfo } from '../../lib/storage';
export function usePair(
  pair: string[] | undefined,
  set: (files: FileInfo[]) => void,
  tabs: (files: FileInfo[]) => void,
  focus: (id: string) => void,
  say: (message: string) => void,
) {
  useEffect(() => {
    let disposed = false;
    void listCards()
      .then((items) => {
        if (disposed) return;
        set(items);
        if (pair?.length !== 2) return;
        const both = items.filter((f) => pair.includes(f.id));
        if (both.length !== 2) {
          say('One of these files is no longer available.');
          return;
        }
        tabs(both);
        focus(pair[0]);
      })
      .catch(() => say('Unable to read workspace.'));
    return () => {
      disposed = true;
    };
  }, [pair, set, tabs, focus, say]);
}
