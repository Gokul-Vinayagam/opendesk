import RowAudit from '../workbench/RowAudit';
import { useState, useMemo } from 'react';
import { useWords } from '../../lib/locale';
import { filterRows, applyVisibleRows } from './sharedGrid';
import { downloadRows } from '../../lib/csvCopy';
export default function FilteredCopy({
  rows,
  cols,
  busy,
  save,
  update,
}: {
  rows: string[][];
  cols: number;
  busy: boolean;
  update: (rows: string[][]) => void;
  save: (slides: boolean, data: string[][]) => Promise<void>;
}) {
  const t = useWords(),
    [column, choose] = useState(0),
    [mode, setMode] = useState('contains'),
    [query, filter] = useState(''),
    [order, sort] = useState(0),
    [header, keep] = useState(true);
  const subset = useMemo(
    () => filterRows(rows, column, query, header, order, mode),
    [rows, column, query, header, order, mode],
  );
  const matches = subset.length - Number(header);
  return (
    <details>
      <summary>{t('Filter export rows')}</summary>
      <p>
        Filter and sort a local copy. Applying corrections updates matching rows in their original
        positions. Hidden rows stay untouched. Formulas export as text.
      </p>
      <label>
        {t('Match column')}
        <select
          aria-label={t('Match column')}
          value={column}
          onChange={(e) => choose(Number(e.target.value))}
        >
          {Array.from({ length: cols }, (_, i) => (
            <option key={i} value={i}>
              {String.fromCharCode(65 + i)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t('Filter shared rows')}
        <select
          aria-label={t('Filter shared rows')}
          value={mode}
          onChange={(e) => setMode(e.target.value)}
        >
          <option value="contains">Contains</option>
          <option value="equal">Equals</option>
          <option value="exclude">Does not contain</option>
          <option value="blank">Empty</option>
          <option value="above">Greater than</option>
          <option value="below">Less than</option>
        </select>
      </label>
      <label hidden={mode === 'blank'}>
        {mode === 'contains'
          ? 'Contains text'
          : mode === 'above' || mode === 'below'
            ? 'Number to compare'
            : 'Text to compare'}
        <input value={query} maxLength={2000} onChange={(e) => filter(e.target.value)} />
      </label>
      <label>
        {t('Sort by match column')}
        <select
          aria-label={t('Sort by match column')}
          value={order}
          onChange={(e) => sort(Number(e.target.value))}
        >
          <option value="0">Original order</option>
          <option value="1">Ascending</option>
          <option value="-1">Descending</option>
        </select>
      </label>
      <label>
        <input type="checkbox" checked={header} onChange={(e) => keep(e.target.checked)} />
        Keep first row as header
      </label>
      <p role="status">
        {matches} matching {matches === 1 ? 'row' : 'rows'}
      </p>
      <RowAudit
        subset
        rows={subset}
        correction={
          matches > 0
            ? {
                label: t('Apply to shared draft'),
                apply: (_, changes) => {
                  if (!changes || busy) throw Error('Wait for the draft and preview again.');
                  const data = applyVisibleRows(rows, subset, changes);
                  if (
                    data.some((r) => r.some((v) => v.length > 2000)) ||
                    data.map((r) => r.join('\t')).join('\n').length > 50000
                  )
                    throw Error('Keep cells under 2,000 characters and the draft within 50,000.');
                  if (confirm('Apply these corrections for everyone in the shared draft?'))
                    update(data);
                },
              }
            : undefined
        }
        header={Number(header)}
        action={{
          label: t('Save reviewed slides'),
          keep: true,
          apply: (result) => {
            const data = result.slice(Number(header));
            if (
              busy ||
              data.length > 100 ||
              data.some((r) => r.length > 16 || r.some((v) => v.length > 2000))
            )
              throw Error(
                'Wait for saves to finish. Use up to 100 records, 16 columns and 2,000 characters per cell.',
              );
            void save(true, data);
          },
        }}
      />
      {matches > 0 && (
        <details>
          <summary>Copy rows for batch templates</summary>
          <p>
            First row must contain the template field names. This includes the displayed column
            order. Copy the text into Batch records in Split view.
          </p>
          <label>
            Filtered tab-separated rows
            <textarea
              readOnly
              rows={4}
              value={subset
                .map((r) => Array.from({ length: cols }, (_, i) => r[i] ?? '').join('\t'))
                .join('\n')}
              onFocus={(e) => e.target.select()}
            />
          </label>
        </details>
      )}
      <fieldset disabled={!matches || busy}>
        <button onClick={() => void save(false, subset)}>Save filtered workbook</button>
        <button onClick={() => void save(true, header ? subset.slice(1) : subset)}>
          Make slides from matches
        </button>
        <button onClick={() => downloadRows(subset, 'Shared table')}>{t('Download CSV')}</button>
      </fieldset>
    </details>
  );
}
