import type { Rule } from './columnChecks';
import type { TableAction, TableInput } from './tableInput';
import { useState, useMemo, lazy, Suspense } from 'react';
import { useWords } from '../../lib/locale';
import { downloadRows } from '../../lib/csvCopy';
const ColumnChecks = lazy(() => import('./ColumnChecks'));
const empty: Rule[] = [];
import { partitionRows } from './audit';
import ReviewBook from './ReviewBook';
import CheckedRows from './CheckedRows';
const CleanTable = lazy(() => import('./CleanTable'));
const CompareRows = lazy(() => import('./CompareRows'));
export default function RowAudit({
  rows,
  header,
  offset = 0,
  action,
  correction = action,
  initial,
  subset = false,
}: {
  rows: string[][];
  header: number;
  offset?: number;
  action?: TableAction;
  correction?: TableAction;
  initial?: TableInput;
  subset?: boolean;
}) {
  const t = useWords(),
    [open, setOpen] = useState(false),
    [key, choose] = useState(0),
    [search, find] = useState(''),
    [count, show] = useState(20);
  const width = useMemo(
    () =>
      open
        ? rows.reduce((n, r) => Math.max(n, r.length), 0)
        : rows[header]?.length || rows[0]?.length || rows.find((r) => r.length)?.length || 0,
    [open, rows, header],
  );

  const index = key < width ? key : 0;
  const names = Array.from(
    { length: width },
    (_, i) => (header ? rows[header - 1]?.[i] : null) || 'Column ' + (i + 1),
  );
  const shape = JSON.stringify([header, names]);
  const [profile, configure] = useState<{ shape: string; rules: Rule[] }>();
  const rules = profile?.shape === shape ? profile.rules : empty;
  const { issues, passing, excluded } = useMemo(
    () =>
      open
        ? partitionRows(rows, index, header, offset, rules)
        : { issues: [], passing: [], excluded: [] },
    [open, rows, index, header, offset, rules],
  );
  if (!width || rows.length <= header) return null;
  const q = search.trim().toLowerCase();
  const matches = q
    ? issues.filter((f) =>
        [String(f.row), f.issue, ...f.values].some((v) => v.toLowerCase().includes(q)),
      )
    : issues;
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{t('Check rows before export')}</summary>
      {open && (
        <>
          <p>
            Check for duplicate rows, unexpected column counts and missing or conflicting keys. Keys
            ignore outer spaces and match case. Row numbers refer to this selection in its current
            order.
          </p>
          <label>
            {t('Key column')}
            <select
              aria-label={t('Key column')}
              value={index}
              onChange={(e) => {
                choose(Number(e.target.value));
                show(20);
              }}
            >
              {names.map((name, i) => (
                <option key={i} value={i}>
                  {i + 1} · {name.slice(0, 60)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('Search flagged rows')}
            <input
              type="search"
              maxLength={150}
              value={search}
              onChange={(e) => {
                find(e.target.value);
                show(20);
              }}
            />
          </label>
          <p role="status">
            {matches.length} of {issues.length} flagged rows shown by this filter
          </p>
          <ReviewBook
            rows={rows}
            names={names}
            column={index}
            header={header}
            offset={offset}
            rules={rules}
          />
          {issues.length > 0 && (
            <CheckedRows
              passing={passing}
              excluded={excluded}
              header={header}
              action={subset ? action : undefined}
            />
          )}
          <Suspense fallback={<p>Loading comparison…</p>}>
            <ColumnChecks
              key={shape}
              named={
                header > 0 &&
                rows[header - 1]?.length === width &&
                rows[header - 1].every((v) => v.trim())
              }
              keyColumn={index}
              selectKey={choose}
              names={names}
              rules={rules}
              change={(next) => {
                configure({ shape, rules: next });
                show(20);
              }}
            />
            <CleanTable
              rows={rows}
              names={names}
              header={header}
              offset={offset}
              action={correction}
            />
            <CompareRows
              action={action}
              initial={initial}
              key={index}
              rows={rows}
              header={header}
              column={index}
            />
          </Suspense>
          <ul style={{ maxHeight: 220, overflow: 'auto', overflowWrap: 'anywhere' }}>
            {matches.slice(0, count).map((f) => (
              <li key={f.row}>
                Row {f.row} · {f.issue} · {(f.values[index] ?? '').slice(0, 100)}
              </li>
            ))}
          </ul>
          {count < matches.length && (
            <button type="button" onClick={() => show(count + 20)}>
              Show more rows
            </button>
          )}
          {matches.length > 0 && (
            <button
              type="button"
              onClick={() =>
                downloadRows(
                  [
                    ['Row', 'Issue', ...names],
                    ...matches.map((f) => [String(f.row), f.issue, ...f.values]),
                  ],
                  'Flagged rows',
                )
              }
            >
              {t('Download flagged rows')}
            </button>
          )}
        </>
      )}
    </details>
  );
}
