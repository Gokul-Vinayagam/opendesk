import { useState, useEffect } from 'react';
import { sheetTask } from '../client';
import type { Book, Results } from '../model';
export function useCalculation(book: Book | undefined, setError: (msg: string) => void) {
  const [values, setValues] = useState<Results>({}),
    [functions, setFunctions] = useState<string[]>([]),
    [calculated, setCalculated] = useState<Book>(),
    [snapshot, freeze] = useState<Book>(),
    [revision, retry] = useState(0);
  const target = snapshot ?? book;
  useEffect(() => {
    if (!target) return;
    const c = new AbortController();
    void sheetTask<{ values: Results; functions: string[] }>(
      { mode: 'calculate', book: target },
      c.signal,
    )
      .then((r) => {
        if (!c.signal.aborted) {
          setValues(r.values);
          setFunctions(r.functions);
          setCalculated(target);
        }
      })
      .catch((e: unknown) => {
        if (!c.signal.aborted) setError(e instanceof Error ? e.message : 'Calculation failed.');
      });
    return () => c.abort();
  }, [target, revision, setError]);
  return {
    values,
    functions,
    manual: !!snapshot,
    stale: !!snapshot && snapshot !== book,
    calculating: target !== calculated,
    toggleManual: () => freeze(snapshot ? undefined : book),
    recalculate: (current?: Book) => {
      if (snapshot) freeze(current ?? book);
      retry((r) => r + 1);
    },
  };
}
