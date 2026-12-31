import { useEffect, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { readEdit, writeEdit, clearEdit } from './editRecovery';
import { useBook } from './useBook';
import {
  addresses,
  address,
  rangeOf,
  blankSheet,
  uniqueSheetName,
  type Book,
  type Sheet,
} from './model';
import { setCells, changeCells, pasteCells, fillRange } from './operations';
import { useCalculation } from './desk/useCalculation';
export function useSheetEditor(id: string) {
  const [recovery] = useState(() => readEdit(id));
  const state = useBook(id),
    [active, setActive] = useState(recovery?.sheet ?? ''),
    [selection, setSelection] = useState(recovery?.range ?? 'A1'),
    [draft, setInput] = useState<string | undefined>(recovery?.text),
    [error, setError] = useState(''),
    [tab, setTab] = useState('Home');
  const [counts, setCounts] = useState({ undo: 0, redo: 0 }),
    [busy, setBusy] = useState(false);
  const undo = useRef<Book[]>([]),
    redo = useRef<Book[]>([]),
    controller = useRef<AbortController>();
  const book = state.value,
    sheet = book?.sheets.find((s) => s.id === active) ?? book?.sheets[0];
  const input = draft ?? sheet?.cells[selection.split(':')[0]]?.input ?? '';
  const calculation = useCalculation(book, setError);
  useEffect(() => () => controller.current?.abort(), []);
  const act = (fn: () => void) => {
    try {
      setError('');
      fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Operation failed. Your workbook is unchanged.');
    }
  };
  const change = (fn: (b: Book) => Book) =>
    state.change((b) => {
      const next = fn(b);
      if (next === b) return b;
      if (
        b.structureLocked &&
        (next.sheets.length !== b.sheets.length ||
          next.sheets.some((s, i) => s.id !== b.sheets[i].id || s.name !== b.sheets[i].name))
      )
        throw Error('Unprotect workbook structure first.');
      if (
        next.sheets.reduce((n, s) => n + Object.keys(s.cells).length, 0) > 200000 ||
        JSON.stringify(next).length > 30000000
      )
        throw Error('Change exceeds the 30 MB or 200,000 cell workbook limit.');
      if (next.sheets.length > 100) throw new Error('A workbook can contain up to 100 sheets.');
      undo.current = [...undo.current.slice(-19), b];
      redo.current = [];
      setCounts({ undo: undo.current.length, redo: 0 });
      return next;
    });
  const update = (fn: (s: Sheet) => Sheet, inputOnly = false) => {
    if (!sheet) return;
    change((b) => {
      const current = b.sheets.find((s) => s.id === sheet.id)!;
      if (current.protected && !inputOnly)
        throw new Error('Unprotect the sheet before changing it.');
      const next = fn(current);
      return next === current
        ? b
        : { ...b, sheets: b.sheets.map((s) => (s.id === sheet.id ? next : s)) };
    });
  };
  const write = (fn: (s: Sheet) => Sheet) => update(fn, true);
  const select = (ref: string, extend = false) =>
    act(() => {
      const r = rangeOf(ref.toUpperCase());
      setInput(undefined);
      clearEdit(id);
      if (extend) {
        const a = rangeOf(selection).s;
        setSelection(
          address(Math.min(a.r, r.s.r), Math.min(a.c, r.s.c)) +
            ':' +
            address(Math.max(a.r, r.e.r), Math.max(a.c, r.e.c)),
        );
      } else setSelection(ref.toUpperCase());
    });
  const commit = () =>
    act(() => {
      if (input !== (sheet?.cells[selection.split(':')[0]]?.input ?? ''))
        write((s) =>
          s.cells[selection.split(':')[0]]?.input === input
            ? s
            : setCells(s, { [selection.split(':')[0]]: input }),
        );
      setInput(undefined);
      clearEdit(id);
    });
  const clear = () =>
    act(() =>
      write((s) => setCells(s, Object.fromEntries(addresses(selection).map((k) => [k, ''])))),
    );
  const copy = () => {
    if (!sheet) return '';
    const { s, e } = rangeOf(selection);
    const rows = [];
    for (let r = s.r; r <= e.r; r++) {
      const row = [];
      for (let c = s.c; c <= e.c; c++) row.push(sheet.cells[address(r, c)]?.input ?? '');
      rows.push(row);
    }
    return rows
      .map((row) =>
        row.map((v) => (/[\t\n"]/.test(v) ? '"' + v.replaceAll('"', '""') + '"' : v)).join('\t'),
      )
      .join('\n');
  };
  const paste = (text: string) =>
    act(() => {
      if (text.length > 5_000_000) throw new Error('Paste is limited to 5 MB.');
      const source = XLSX.read(text, { type: 'string', FS: '\t', raw: true });
      const rows = XLSX.utils.sheet_to_json<string[]>(source.Sheets[source.SheetNames[0]], {
        header: 1,
        defval: '',
        raw: false,
      });
      write((s) => pasteCells(s, selection.split(':')[0], rows));
    });
  const history = (back: boolean) =>
    act(() => {
      if (!book) return;
      const from = back ? undo : redo,
        to = back ? redo : undo;
      const next = from.current.pop();
      if (next) {
        to.current.push(book);
        state.change(() => next);
        setCounts({ undo: undo.current.length, redo: redo.current.length });
        setInput(undefined);
        clearEdit(id);
      }
    });
  const run = (fn: (signal: AbortSignal) => Promise<void>) => {
    if (busy) return;
    const c = new AbortController();
    controller.current = c;
    setBusy(true);
    setError('');
    void fn(c.signal)
      .catch((e: unknown) =>
        setError(
          c.signal.aborted
            ? 'Cancelled. Workbook unchanged.'
            : e instanceof Error
              ? e.message
              : 'Operation failed.',
        ),
      )
      .finally(() => setBusy(false));
  };
  return {
    state,
    hasDraft: draft !== undefined,
    resetHistory: () => {
      undo.current = [];
      redo.current = [];
      setCounts({ undo: 0, redo: 0 });
    },
    book,
    sheet,
    active,
    setActive,
    selection,
    select,
    input,
    setInput: (text: string) => {
      setInput(text);
      if (sheet) writeEdit(id, { sheet: sheet.id, range: selection, text });
    },
    draftDirty:
      draft !== undefined && draft !== (sheet?.cells[selection.split(':')[0]]?.input ?? ''),
    commit,
    error,
    setError,
    tab,
    setTab,
    ...calculation,
    busy,
    act,
    change,
    update,
    write,
    clear,
    copy,
    paste,
    history,
    run,
    undo: counts.undo,
    redo: counts.redo,
    edit: (text?: string) => {
      if (text !== undefined) {
        setInput(text);
        if (sheet) writeEdit(id, { sheet: sheet.id, range: selection, text });
      }
      document.getElementById('sheet-cell-input')?.focus();
    },
    fill: (direction: 'down' | 'right') =>
      act(() => update((s) => fillRange(s, selection, direction))),
    style: (style: import('./model').Style) =>
      act(() =>
        update((s) =>
          changeCells(s, addresses(selection), (c) => ({ ...c, style: { ...c.style, ...style } })),
        ),
      ),
    merge: () =>
      act(() =>
        update((s) => {
          const refs = addresses(selection);
          if (refs.slice(1).some((k) => s.cells[k]?.input))
            throw new Error('Merging would discard data. Clear all but the top-left cell first.');
          if (s.merges.some((m) => addresses(m).some((k) => refs.includes(k))))
            throw new Error('Unmerge overlapping cells first.');
          return { ...s, merges: [...s.merges, selection] };
        }),
      ),
    unmerge: () =>
      act(() =>
        update((s) => ({
          ...s,
          merges: s.merges.filter(
            (m) => !addresses(m).some((k) => addresses(selection).includes(k)),
          ),
        })),
      ),
    addSheet: () =>
      act(() => {
        const s = blankSheet(uniqueSheetName(book!));
        change((b) => ({ ...b, sheets: [...b.sheets, s] }));
        setActive(s.id);
        setSelection('A1');
      }),

    cancel: () => controller.current?.abort(),
  };
}
