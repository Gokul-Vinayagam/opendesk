import { useState } from 'react';
import { Link } from 'react-router-dom';
import { defaults, cleanRows } from './cleanRows';
import type { TableAction } from './tableInput';
import { downloadRows } from '../../lib/csvCopy';
import { useWords } from '../../lib/locale';
import { saveReview } from './saveReview';
type Review = ReturnType<typeof cleanRows> & { source: string[][]; header: number };
const settings = [
  ['trim', 'Trim cell edges'],
  ['spaces', 'Collapse repeated spaces'],
  ['pad', 'Pad short rows with empty cells'],
  ['fill', 'Fill down the chosen column'],
  ['empty', 'Remove empty rows'],
  ['repeated', 'Remove repeated headings'],
  ['duplicates', 'Remove duplicate records'],
] as const;
export default function CleanTable({
  rows,
  header,
  offset,
  action,
  names,
}: {
  rows: string[][];
  header: number;
  offset: number;
  action?: TableAction;
  names: string[];
}) {
  const t = useWords(),
    [options, set] = useState(defaults),
    [review, show] = useState<Review>(),
    [page, go] = useState(0),
    [message, say] = useState(''),
    [busy, lock] = useState(false),
    [url, link] = useState('');
  const fresh =
    review &&
    review.header === header &&
    (review.source === rows ||
      (review.source.length === rows.length &&
        review.source.every(
          (r, i) => r.length === rows[i].length && r.every((v, j) => v === rows[i][j]),
        )));
  function reset() {
    say('');
    show(undefined);
    go(0);
    link('');
  }
  function change(update: Partial<typeof defaults>) {
    reset();
    set({ ...options, ...update });
  }
  function preview() {
    reset();
    try {
      if (options.column >= names.length) throw Error('Choose a column again.');
      show({ ...cleanRows(rows, header, options), source: rows, header });
    } catch (e) {
      say(e instanceof Error ? e.message : 'Check the table.');
    }
  }
  async function save(apply: boolean) {
    if (!review || !fresh) return;
    say('');
    lock(true);
    try {
      if (apply && action) {
        action.apply(review.output);
        reset();
      } else link(await saveReview(review.output, header));
    } catch (e) {
      say(e instanceof Error ? e.message : 'Cannot use these rows.');
    } finally {
      lock(false);
    }
  }
  return (
    <details>
      <summary>{t('Clean up rows')}</summary>
      <p>
        Headings stay unchanged. Corrections are case-sensitive. Preview changes before applying or
        saving a copy. Blank rows stop fill-down.
      </p>
      <fieldset disabled={busy}>
        <label>
          {t('Correction column')}
          <select
            aria-label={t('Correction column')}
            value={options.column}
            onChange={(e) => change({ column: Number(e.target.value) })}
          >
            {names.map((name, i) => (
              <option key={i} value={i}>
                {i + 1} · {name.slice(0, 60)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('Find in column')}
          <input
            maxLength={500}
            value={options.find}
            onChange={(e) => change({ find: e.target.value })}
          />
        </label>
        <label>
          {t('Corrected text')}
          <input
            maxLength={500}
            value={options.value}
            onChange={(e) => change({ value: e.target.value })}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={options.whole}
            onChange={(e) => change({ whole: e.target.checked })}
          />
          Match the whole cell
        </label>
        {settings.map(([key, label]) =>
          key === 'repeated' && !header ? null : (
            <label key={key}>
              <input
                type="checkbox"
                checked={options[key]}
                onChange={(e) => change({ [key]: e.target.checked })}
              />
              {t(label)}
            </label>
          ),
        )}
        <button type="button" onClick={preview}>
          {t('Preview corrections')}
        </button>
        {review && !fresh && <p role="alert">Source changed. Preview corrections again.</p>}
        {review && fresh && (
          <>
            <p role="status">
              {review.changes.length} affected · {review.removed} removed ·{' '}
              {review.output.length - header} records after cleanup
            </p>
            {!!review.changes.length && (
              <>
                <div style={{ overflow: 'auto', maxHeight: 280 }}>
                  <table>
                    <thead>
                      <tr>
                        <th>Row</th>
                        <th>{t('Current')}</th>
                        <th>{t('After cleanup')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {review.changes.slice(page, page + 10).map((r) => (
                        <tr key={r.index}>
                          <th scope="row">{offset + 1 + r.index}</th>
                          {[r.before, r.after].map((values, i) => (
                            <td
                              key={i}
                              style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
                            >
                              {values
                                ? values.map((v, j) => (
                                    <div key={j}>
                                      {j + 1} · {v || '∅'}
                                    </div>
                                  ))
                                : t('Removed row')}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {page > 0 && (
                  <button type="button" onClick={() => go(page - 10)}>
                    Previous changes
                  </button>
                )}
                {page + 10 < review.changes.length && (
                  <button type="button" onClick={() => go(page + 10)}>
                    Next changes
                  </button>
                )}
                {review.output.length > header && (
                  <>
                    <button
                      type="button"
                      onClick={() => downloadRows(review.output, 'Corrected table')}
                    >
                      Download corrected CSV
                    </button>
                    <button type="button" onClick={() => void save(false)}>
                      {t('Save corrected workbook')}
                    </button>
                    {action && (
                      <button type="button" onClick={() => void save(true)}>
                        {action.label}
                      </button>
                    )}
                  </>
                )}
              </>
            )}
            {url && <Link to={url}>Open corrected workbook</Link>}
          </>
        )}
        {message && <p role="alert">{message}</p>}
      </fieldset>
    </details>
  );
}
