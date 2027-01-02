import CorrectionRows from './CorrectionRows';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { defaults, cleanRows, reviewedRows } from './cleanRows';
import type { TableAction } from './tableInput';
import { downloadRows } from '../../lib/csvCopy';
import { useWords } from '../../lib/locale';
import { saveReview } from './saveReview';
type Review = ReturnType<typeof cleanRows> & { source: string[][]; header: number };
const settings = [
  ['onlyColumn', 'Limit text cleanup to the correction column'],
  ['unicode', 'Normalize Unicode text'],
  ['artifacts', 'Remove soft hyphens and zero-width spaces'],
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
    [skipped, skip] = useState(new Set<number>()),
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
  const selected = useMemo(
    () => review && reviewedRows(review.source, review.changes, skipped),
    [review, skipped],
  );
  function choose(indices: Set<number>) {
    skip(indices);
    say('');
    link('');
  }
  function reset() {
    skip(new Set());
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
    if (!review || !fresh || !selected?.affected || selected.tooLarge) return;
    say('');
    lock(true);
    try {
      if (apply && action) {
        action.apply(selected.output, selected.chosen);
        reset();
      } else link(await saveReview(selected.output, header));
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
        <details>
          <summary>{t('Use a correction list')}</summary>
          <p>
            Paste up to 500 tab-separated pairs, one per line, without headings. Leave Find in
            column empty. Each whole cell is matched once after text cleanup. A blank replacement
            clears it.
          </p>
          <label>
            {t('Original and replacement values')}
            <textarea
              rows={4}
              maxLength={50000}
              value={options.pairs}
              onChange={(e) => change({ pairs: e.target.value })}
            />
          </label>
        </details>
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
        {review && fresh && selected && (
          <>
            <p role="status">
              {selected.affected} affected · {selected.removed} removed ·{' '}
              {selected.output.length - header} records after cleanup
            </p>
            {!!review.changes.length && (
              <>
                <p>
                  Uncheck a change to keep the original row. Other suggested values and removals
                  stay as previewed.
                </p>
                <button type="button" onClick={() => choose(new Set())}>
                  {t('Select all corrections')}
                </button>
                <button
                  type="button"
                  onClick={() => choose(new Set(review.changes.map((c) => c.index)))}
                >
                  {t('Clear correction selection')}
                </button>
                <CorrectionRows
                  changes={review.changes.slice(page, page + 10)}
                  skipped={skipped}
                  choose={choose}
                  offset={offset}
                />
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
                {selected.tooLarge && (
                  <p role="alert">Reduce the corrected table to 500,000 characters.</p>
                )}
                {!!selected.affected && !selected.tooLarge && selected.output.length > header && (
                  <>
                    <button
                      type="button"
                      onClick={() => downloadRows(selected.output, 'Corrected table')}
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
