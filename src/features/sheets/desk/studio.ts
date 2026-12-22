import { createContext, useContext, useMemo, useState } from 'react';
import type { useSheetEditor } from '../useSheetEditor';
import { addresses, type Cell, type Sheet, type Style } from '../model';
import { changeCells, setCells } from '../operations';
import { profile } from './data';
import { destination, trace } from './trace';
type E = ReturnType<typeof useSheetEditor>;
export const initial = {
  zoom: 100,
  headings: true,
  grid: true,
  formula: true,
  highlight: false,
  eye: false,
  expressions: false,
  breaks: false,
  comments: true,
  split: '',
  sync: false,
};
export function useStudioState(e: E) {
  const [view, set] = useState(initial),
    [panel, open] = useState(''),
    [recent, remember] = useState<string[]>([]),
    [paint, pick] = useState<Style>(),
    [clipboard, copy] = useState('');
  const s = e.sheet!,
    b = e.book!,
    r = e.selection,
    k = r.split(':')[0],
    v = e.values[s?.id] ?? {},
    c = s?.cells[k] ?? { input: '' };
  const stats = useMemo(() => {
    if (!s) return;
    try {
      return profile(addresses(r).map((key) => e.values[s.id]?.[key] ?? ''));
    } catch {
      return;
    }
  }, [r, s, e.values]);
  const refs = useMemo(
    () =>
      s && ['Trace precedents', 'Trace dependents', 'Evaluate formula'].includes(panel)
        ? trace(panel, b, s, k)
        : [],
    [s, b, k, panel],
  );
  const tab = (name: string) => {
    open('');
    e.setTab(name);
  };
  const change = (fn: (sheet: Sheet) => Sheet) => e.act(() => e.update(fn));
  const cell = (fields: Partial<Cell>) =>
    change((sheet) => changeCells(sheet, [k], (cell) => ({ ...cell, ...fields })));
  const put = (text: string, ref = k) =>
    e.act(() => {
      e.write((sheet) => setCells(sheet, { [ref]: text }));
      e.select(ref);
    });
  const select = (range: string, extend?: boolean) => {
    if (paint) {
      change((sheet) =>
        changeCells(sheet, addresses(range), (cell) => ({ ...cell, style: paint })),
      );
      pick(undefined);
    }
    e.select(range, extend);
  };
  const quick = (fn: string) =>
    e.act(() => {
      const to = destination(r);
      if (s.cells[to]?.input || s.cells[to]?.picture)
        throw Error(to + ' is occupied. Choose a different range or use Insert function.');
      put('=' + fn + '(' + r + ')', to);
      remember([fn, ...recent.filter((t) => t !== fn)].slice(0, 10));
    });
  const patch = (fields: Partial<typeof initial>) => set((a) => ({ ...a, ...fields }));
  const statsValue = (x: number) => x.toLocaleString(undefined, { maximumFractionDigits: 6 });
  return {
    e,
    s,
    b,
    r,
    k,
    v,
    c,
    stats,
    statsValue,
    view,
    patch,
    tab,
    panel,
    open,
    change,
    cell,
    put,
    select,
    paint,
    pick,
    clipboard,
    copy,
    refs,
    quick,
    recent,
    remember,
  };
}
export const Context = createContext<ReturnType<typeof useStudioState> | null>(null);
export function useStudio() {
  return useContext(Context)!;
}
