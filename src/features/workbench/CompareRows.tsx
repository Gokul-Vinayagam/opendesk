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
  const [raw, paste] = useState(''),
    [filter, find] = useState(''),
    [shown, show] = useState(20);
  const t = useWords();
  const result = useMemo(() => {
    if (!raw) return '';
    try {
      return matchTables(rows, header, column, raw);
    } catch (e) {
      return e instanceof Error ? e.message : 'Check both tables.';
    }
  }, [rows, header, column, raw]);
  const [review, update] = useState<{ source: Match[]; choices: Map<string, Decision> }>();
  const [busy, lock] = useState(false),
    [message, say] = useState(''),
    [url, link] = useState('');
  const list = typeof result === 'string' ? [] : result;
  const choices = review?.source === list ? review.choices : new Map<string, Decision>();
  const changes = list.filter((r) => r.state !== 'Unchanged');
  const visible = changes.filter((r) => r.key.toLowerCase().includes(filter.toLowerCase()));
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
        Paste tab-separated values.{' '}
        {header === 1
          ? 'Include one heading row. Headings may be reordered.'
          : 'Paste only data rows in the current column order.'}{' '}
        The chosen key must be unique and nonempty. Unchanged and unmatched rows are kept unless
        omitted. Your sources stay unchanged.
      </p>
      <fieldset disabled={busy}>
        <label>
          {t('Incoming table')}
          <textarea
            rows={4}
            maxLength={500000}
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
              Find key
              <input
                type="search"
                value={filter}
                onChange={(e) => {
                  find(e.target.value);
                  show(20);
                }}
              />
            </label>
            <div style={{ overflow: 'auto', maxHeight: 300, overflowWrap: 'anywhere' }}>
              {visible.slice(0, shown).map((r) => (
                <fieldset key={r.key}>
                  <legend>
                    {r.key} · {r.state}
                  </legend>
                  {Array.from(r.left ?? r.right ?? [], (_, i) =>
                    r.left && r.right && r.left[i] === r.right[i] ? null : (
                      <p key={i}>
                        <strong>{header === 1 ? rows[0][i] : 'Column ' + (i + 1)}</strong>{' '}
                        {r.left && <>Current “{r.left[i]}” </>}
                        {r.right && <>Incoming “{r.right[i]}”</>}
                      </p>
                    ),
                  )}
                  <label>
                    Keep for {r.key}
                    <select
                      aria-label={'Keep for ' + r.key}
                      value={
                        choices.get(r.key) ??
                        (r.state === 'Changed' ? '' : r.left ? 'Current' : 'Incoming')
                      }
                      onChange={(e) => {
                        const next = new Map(choices);
                        if (e.target.value) next.set(r.key, e.target.value as Decision);
                        else next.delete(r.key);
                        update({ source: list, choices: next });
                        link('');
                        say('');
                      }}
                    >
                      {r.state === 'Changed' && <option value="">Choose a version</option>}
                      {r.left && <option>Current</option>}
                      {r.right && <option>Incoming</option>}
                      <option>Omit</option>
                    </select>
                  </label>
                </fieldset>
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
