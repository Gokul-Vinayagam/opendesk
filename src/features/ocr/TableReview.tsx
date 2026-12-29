import { useWords } from '../../lib/locale';
import { inferCuts } from './boundaries';
import Repair from './Repair';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { continuous } from './continuous';
import { literal } from './table';
import type { OcrPage } from './types';
export default function TableReview({
  page,
  pages,
  disabled,
}: {
  pages: OcrPage[];
  page: OcrPage;
  disabled: boolean;
}) {
  const t = useWords();
  const [all, combine] = useState(false),
    [skip, omit] = useState(true),
    [trace, track] = useState(false);
  const [cuts, boundaries] = useState('');
  const [gap, setGap] = useState(1.6),
    [value, set] = useState(''),
    [id, saved] = useState(''),
    [error, warn] = useState(''),
    [busy, working] = useState(false);
  function detect() {
    try {
      warn('');
      saved('');
      const points = cuts.trim() ? cuts.split(',').map(Number) : [];
      if (points.some((n) => !(n > 0 && n < 100)))
        throw Error('Enter boundaries between 0 and 100 percent.');
      set(continuous(all ? pages : [page], gap, points, all && skip, trace));
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Check the source page.');
    }
  }
  const rows = value.split('\n').map((line) => line.split('\t'));
  const excessive =
    rows.length > 8000 ||
    rows.some((r) => r.length > 80) ||
    rows.reduce((n, r) => n + r.length, 0) > 25000;
  async function create() {
    working(true);
    warn('');
    try {
      const { blankBook, saveBook } = await import('../sheets/model');
      const { pasteCells } = await import('../sheets/operations');
      const b = blankBook((page.name + ' table ' + page.number).slice(0, 90));
      b.sheets[0] = pasteCells(
        b.sheets[0],
        'A1',
        rows.map((r) => r.map(literal)),
      );
      saved((await saveBook(b)).id);
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Could not save table.');
    } finally {
      working(false);
    }
  }
  return (
    <details>
      <summary>Extract table to Sheets</summary>
      <p>
        Repeating word positions suggest columns. Corrected lines stay together. Adjust the gap and
        detect again to reset the preview.
      </p>
      <fieldset disabled={disabled || busy}>
        <label>
          Column gap · {gap} × letter height{' '}
          <input
            type="range"
            min=".4"
            max="5"
            step=".1"
            value={gap}
            onChange={(e) => setGap(+e.target.value)}
          />
        </label>
        {page.width && (
          <label>
            Fixed column edges (% of page width, optional)
            <input
              placeholder="25, 60, 80"
              maxLength={400}
              value={cuts}
              onChange={(e) => boundaries(e.target.value)}
            />
          </label>
        )}
        {page.width && (
          <button
            onClick={() => {
              try {
                boundaries(inferCuts(all ? pages : [page], gap).join(', '));
                warn(
                  'Suggested boundaries ready. Review the percentages and detect the table again.',
                );
              } catch (e) {
                warn(e instanceof Error ? e.message : 'Check the scans.');
              }
            }}
          >
            {t('Suggest column boundaries')}
          </button>
        )}
        {pages.length > 1 && (
          <label>
            <input type="checkbox" checked={all} onChange={(e) => combine(e.target.checked)} />
            Combine tables from all {pages.length} pages
          </label>
        )}
        {all && (
          <label>
            <input type="checkbox" checked={skip} onChange={(e) => omit(e.target.checked)} />
            Skip matching first rows on later pages
          </label>
        )}
        <label>
          <input type="checkbox" checked={trace} onChange={(e) => track(e.target.checked)} />
          Include source page numbers
        </label>
        <button onClick={detect}>Detect columns</button>
        {value !== '' && (
          <>
            {!excessive && (
              <Repair
                key={page.id}
                rows={rows}
                apply={(v) => {
                  set(v);
                  saved('');
                }}
              />
            )}
            <label>
              Review table · use tabs between cells
              <textarea
                aria-label="Review table · use tabs between cells"
                value={value}
                maxLength={250000}
                onKeyDown={(e) => {
                  if (e.key !== 'Tab' || !e.ctrlKey) return;
                  e.preventDefault();
                  const el = e.currentTarget;
                  el.setRangeText('\t', el.selectionStart, el.selectionEnd, 'end');
                  set(el.value);
                  saved('');
                }}
                onChange={(e) => {
                  set(e.target.value);
                  saved('');
                }}
              />
            </label>
            {excessive && (
              <p role="alert">Reduce the table to 8,000 rows, 80 columns and 25,000 cells.</p>
            )}
            <div style={{ overflow: 'auto', maxHeight: 220 }}>
              <table>
                <tbody>
                  {!excessive &&
                    rows.slice(0, 60).map((row, i) => (
                      <tr key={i}>
                        {row.map((v, k) => (
                          <td key={k} style={{ padding: 6, border: '1px solid var(--rim)' }}>
                            {v}
                          </td>
                        ))}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <p>
              {rows.length} rows · Preview shows up to 60. Verify low-confidence words against the
              scan.
            </p>
            <button onClick={() => void create()} disabled={!!id || excessive}>
              Save as workbook
            </button>
            {id && <Link to={'/sheets/?id=' + id}>Open in Sheets</Link>}
          </>
        )}
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
