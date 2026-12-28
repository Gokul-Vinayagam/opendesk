import { useState } from 'react';
import { useStudio } from './studio';
import { combination, literal } from './data';
import {
  rangeOf,
  address,
  addresses,
  uniqueSheetName,
  type Book,
  type Sheet,
  type Results,
} from '../model';
import { setCells, pasteCells } from '../operations';
import { sheetTask } from '../client';
import { within } from './properties';
import type { PivotSpec } from '../pivot';
export function Transfer() {
  const { e, s, b, r, v, panel, quick, open } = useStudio();
  const [pick, choose] = useState(b.sheets.find((t) => t !== s)?.id ?? '');
  function add(list: Sheet[]) {
    e.change((book) => ({ ...book, sheets: [...book.sheets, ...list] }));
    e.setActive(list[0].id);
    e.select('A1');
    open('');
  }
  if (panel === 'Subtotal')
    return (
      <>
        <p>Summarize visible rows in one column. The result goes directly below your selection.</p>
        {['SUM', 'AVERAGE', 'COUNT', 'MIN', 'MAX'].map((fn) => (
          <button
            key={fn}
            onClick={() =>
              e.act(() => {
                const { s: a, e: z } = rangeOf(r);
                if (a.c !== z.c) throw Error('Select one column.');
                const to = address(z.r + 1, a.c);
                const nums = addresses(r).filter(
                  (k) =>
                    !s.groups?.some((g) => g.hidden && within(k, g.range)) &&
                    Object.entries(s.filters).every(
                      ([col, filter]) =>
                        !filter ||
                        positionRow(k) === 0 ||
                        String(v[address(positionRow(k), +col)] ?? '')
                          .toLowerCase()
                          .includes(filter.toLowerCase()),
                    ),
                );
                if (nums.length === addresses(r).length) {
                  quick(fn);
                  return;
                }
                if (!nums.length || nums.length > 200 || s.cells[to]?.input)
                  throw Error('Use 1–200 visible rows and leave the cell below empty.');
                e.update((t) => setCells(t, { [to]: '=' + fn + '(' + nums.join(',') + ')' }));
              })
            }
          >
            {fn}
          </button>
        ))}
        <small>
          References reflect the currently visible rows. Insert again after changing filters.
        </small>
      </>
    );
  if (panel === 'Get data')
    return (
      <label>
        Import a workbook’s first sheet as a new sheet of calculated values
        <input
          type="file"
          accept=".xlsx,.xls,.csv,.ods,.tsv,.opensheet"
          onChange={(ev) => {
            const file = ev.target.files?.[0];
            if (!file) return;
            e.run(async (signal) => {
              const copy = await sheetTask<Book>(
                { mode: 'import', data: await file.arrayBuffer(), name: file.name },
                signal,
              );
              const { values } = await sheetTask<{ values: Results }>(
                { mode: 'calculate', book: copy },
                signal,
              );
              const first = copy.sheets[0];
              const sheet = {
                ...first,
                id: crypto.randomUUID(),
                name: uniqueSheetName(b, 'Import '),
                protected: false,
                pivot: undefined,
                cells: Object.fromEntries(
                  Object.entries(values[first.id]).map(([k, x]) => [
                    k,
                    { input: typeof x === 'string' ? "'" + x : String(x) },
                  ]),
                ),
              };
              add([sheet]);
            });
          }}
        />
      </label>
    );
  if (panel === 'Refresh all')
    return (
      <>
        <p>Recalculate formulas and rebuild all linked pivots from their stored sources.</p>
        <button
          onClick={() =>
            e.run(async (signal) => {
              let next = b;
              for (const t of b.sheets)
                if (t.pivot) {
                  const fresh = await sheetTask<Sheet>(
                    { mode: 'pivot', book: next, pivot: t.pivot as PivotSpec, sheetId: t.id },
                    signal,
                  );
                  next = { ...next, sheets: next.sheets.map((x) => (x.id === t.id ? fresh : x)) };
                }
              e.change((current) => {
                if (current !== b) throw Error('Workbook changed. Retry refresh.');
                return next;
              });
              e.recalculate(next);
            })
          }
        >
          Refresh workbook
        </button>
      </>
    );
  return (
    <>
      <p>
        {panel === 'Split sheets'
          ? 'The first selected row becomes the header. Create a sheet per unique value in the first column.'
          : panel === 'Consolidate'
            ? 'Sum matching numeric positions in the selected range on both sheets.'
            : 'Stack the used cells from this sheet and another sheet.'}{' '}
        Results are value copies. Originals stay in place.
      </p>
      {panel !== 'Split sheets' && (
        <label>
          Second worksheet
          <select value={pick} onChange={(v) => choose(v.target.value)}>
            {b.sheets
              .filter((a) => a !== s)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </select>
        </label>
      )}
      <button
        disabled={e.calculating || e.stale}
        onClick={() => e.act(() => add(combination(b, s, r, e.values, panel, pick)))}
      >
        Create result
      </button>
    </>
  );
}
const positionRow = (k: string) => rangeOf(k).s.r;
export function Form() {
  const { r, s, change, v } = useStudio(),
    { s: first, e: last } = rangeOf(r);
  const [data, set] = useState<Record<string, string>>({});
  const width = last.c - first.c + 1;
  if (width > 50) return <p>Select up to 50 columns.</p>;
  return (
    <>
      <p>Select column headings to append a record below the last used row.</p>
      {Array.from({ length: width }, (_, i) => {
        const k = address(first.r, first.c + i);
        return (
          <label key={k}>
            {String(v[k] || k)}
            <input
              value={data[k] ?? ''}
              onChange={(ev) => set({ ...data, [k]: ev.target.value })}
            />
          </label>
        );
      })}
      <button
        onClick={() =>
          change((t) => {
            const row =
              Object.keys(s.cells).reduce((n, k) => Math.max(n, positionRow(k)), first.r) + 1;
            const next = pasteCells(t, address(row, first.c), [
              Array.from({ length: width }, (_, i) =>
                literal(data[address(first.r, first.c + i)] ?? ''),
              ),
            ]);
            set({});
            return next;
          })
        }
      >
        Append record
      </button>
    </>
  );
}
