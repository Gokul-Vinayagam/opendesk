import ResolveRow from './ResolveRow';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useWords } from '../../lib/locale';
import { fileRoute } from '../../lib/fileRoute';
import { downloadRows } from '../../lib/csvCopy';
import { matchTables, mergeRows, type Decision, type Match } from './tableMerge';
export default function CompareRows({
  rows,
  header,
  column,
}: {
  rows: string[][];
  header: number;
  column: number;
}) {
  const [second, pair] = useState(-1),
    [csv, format] = useState(false),
    [unresolved, restrict] = useState(false);
  const [raw, paste] = useState(''),
    [filter, find] = useState(''),
    [shown, show] = useState(20);
  const t = useWords();
  const result = useMemo(() => {
    if (!raw) return '';
    try {
      return matchTables(rows, header, column, raw, second, csv);
    } catch (e) {
      return e instanceof Error ? e.message : 'Check both tables.';
    }
  }, [rows, header, column, raw, second, csv]);
  const [review, update] = useState<{
    source: Match[];
    headings?: string[];
    choices: Map<string, Decision>;
  }>();
  const [busy, lock] = useState(false),
    [message, say] = useState(''),
    [url, link] = useState('');
  const list = typeof result === 'string' ? [] : result;
  // Parent views can rebuild equivalent arrays while reporting autosave status.
  // Reuse decisions only when both versions, key identities and column names still match.
  const headings = header === 1 ? rows[0] : undefined;
  const choices =
    review &&
    (review.source === list ||
      (review.source.length === list.length &&
        JSON.stringify(review.headings) === JSON.stringify(headings) &&
        review.source.every(
          (m, i) =>
            m.key === list[i].key &&
            JSON.stringify([m.left, m.right]) === JSON.stringify([list[i].left, list[i].right]),
        )))
      ? review.choices
      : new Map<string, Decision>();
  const changes = list.filter((r) => r.state !== 'Unchanged');
  const visible = changes.filter(
    (r) =>
      (!unresolved || mergeRows([r], choices).pending > 0) &&
      (r.label ?? r.key).toLowerCase().includes(filter.toLowerCase()),
  );
  const { data, pending } = mergeRows(list, choices);
  const output = [...rows.slice(0, header), ...data];
  async function save() {
    lock(true);
    say('');
    link('');
    try {
      const { gridBook } = await import('./sharedGrid');
      const { saveBook, extent, scalar } = await import('../sheets/model');
      if (output.some((r) => r.some((v) => v.length > 32766)))
        throw Error('Shorten cells to 32,766 characters for Sheets.');
      const b = await gridBook(output, false);
      b.name = 'Reconciled table';
      const sheet = b.sheets[0];
      sheet.freeze = header;
      for (const c of Object.values(sheet.cells))
        if (!c.input.startsWith("'") && typeof scalar(c.input) !== 'string')
          c.input = "'" + c.input;
      const size = extent(sheet);
      sheet.rows = Math.max(sheet.rows, size.r + 1);
      sheet.cols = Math.max(sheet.cols, size.c + 1);
      const { readNative } = await import('../sheets/validate');
      link(fileRoute(await saveBook(readNative(JSON.stringify(b)))));
    } catch (e) {
      say(e instanceof Error ? e.message : 'Cannot save this workbook.');
    } finally {
      lock(false);
    }
  }
  return (
    <details>
      <summary>{t('Compare another table')}</summary>
      <p>
        Paste up to 500,000 characters of tab-separated values or CSV.{' '}
        {header === 1
          ? 'Include one heading row. Headings may be reordered.'
          : 'Paste only data rows in the current column order.'}{' '}
        Choose one or two columns that together identify each record. For a changed row, choose a
        version or pick each changed field. Unchanged and unmatched rows are kept unless omitted.
        Your sources stay unchanged.
      </p>
      <fieldset disabled={busy}>
        <label>
          {t('Second key column')}
          <select
            aria-label={t('Second key column')}
            value={second}
            onChange={(e) => {
              update(undefined);
              pair(Number(e.target.value));
              link('');
              say('');
              show(20);
            }}
          >
            <option value={-1}>{t('None')}</option>
            {rows[header]?.map((_, i) =>
              i === column ? null : (
                <option key={i} value={i}>
                  {i + 1} · {header ? rows[header - 1][i] : 'Column ' + (i + 1)}
                </option>
              ),
            )}
          </select>
        </label>
        <label>
          {t('Input format')}
          <select
            aria-label={t('Input format')}
            value={csv ? 'CSV' : 'TSV'}
            onChange={(e) => {
              update(undefined);
              format(e.target.value === 'CSV');
              link('');
              say('');
              show(20);
            }}
          >
            <option>TSV</option>
            <option>CSV</option>
          </select>
        </label>
        <label>
          {t('Incoming table')}
          <textarea
            rows={4}
            value={raw}
            onChange={(e) => {
              paste(e.target.value);
              find('');
              show(20);
              say('');
              link('');
              update(undefined);
            }}
          />
        </label>
        {typeof result === 'string' ? (
          result && <p role="alert">{result}</p>
        ) : (
          <>
            <p role="status">
              {list.length - changes.length} unchanged · {changes.length} differences · {pending}{' '}
              unresolved
            </p>
            <label>
              {t('Find key')}
              <input
                type="search"
                value={filter}
                onChange={(e) => {
                  find(e.target.value);
                  show(20);
                }}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={unresolved}
                onChange={(e) => {
                  restrict(e.target.checked);
                  show(20);
                }}
              />
              {t('Only unresolved rows')}
            </label>
            <div style={{ overflow: 'auto', maxHeight: 300, overflowWrap: 'anywhere' }}>
              {visible.slice(0, shown).map((r) => (
                <ResolveRow
                  key={r.key}
                  row={r}
                  headings={headings}
                  decision={choices.get(r.key)}
                  choose={(decision) => {
                    const next = new Map(choices);
                    if (decision) next.set(r.key, decision);
                    else next.delete(r.key);
                    update({ source: list, headings, choices: next });
                    link('');
                    say('');
                  }}
                />
              ))}
              {shown < visible.length && (
                <button type="button" onClick={() => show(shown + 20)}>
                  Show more differences
                </button>
              )}
            </div>
            <p>
              Resolve every changed key before export. Search only filters the review list. Formulas
              are kept as text.
            </p>
            <button
              type="button"
              disabled={!!pending || !data.length}
              onClick={() => downloadRows(output, 'Reconciled table')}
            >
              Download reconciled CSV
            </button>
            <button type="button" disabled={!!pending || !data.length} onClick={() => void save()}>
              {t('Save reconciled workbook')}
            </button>
            {url && <Link to={url}>Open reconciled workbook</Link>}
            {message && <p role="alert">{message}</p>}
          </>
        )}
      </fieldset>
    </details>
  );
}
