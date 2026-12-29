import { downloadRows } from '../../lib/csvCopy';
import { headerSpans } from './headerSpans';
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
  const [depth, setDepth] = useState(0),
    [omitSpan, skipSpan] = useState<number[]>([]);
  const [all, combine] = useState(false),
    [skip, omit] = useState(true),
    [trace, track] = useState(false);
  function resetSpans() {
    setDepth(0);
    skipSpan([]);
    saved('');
  }
  const [cuts, boundaries] = useState('');
  const [gap, setGap] = useState(1.6),
    [value, set] = useState(''),
    [id, saved] = useState(''),
    [error, warn] = useState(''),
    [busy, working] = useState(false);
  function detect() {
    try {
      warn('');
      resetSpans();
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
  const spans = excessive ? [] : headerSpans(rows, depth, trace);
  async function create() {
    working(true);
    warn('');
    try {
      const { blankBook, saveBook, address } = await import('../sheets/model');
      const { pasteCells } = await import('../sheets/operations');
      const b = blankBook((page.name + ' table ' + page.number).slice(0, 90));
      b.sheets[0] = pasteCells(
        b.sheets[0],
        'A1',
        rows.map((r) => r.map(literal)),
      );
      b.sheets[0].merges = spans.flatMap(({ r, first, last }, i) =>
        omitSpan.includes(i) ? [] : [address(r, first) + ':' + address(r, last)],
      );
      b.sheets[0].freeze = depth < rows.length ? depth : 0;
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
      <p>Adjust the gap and detect again to reset the preview. Corrected lines stay together.</p>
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
                  resetSpans();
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
                  resetSpans();
                }}
                onChange={(e) => {
                  set(e.target.value);
                  resetSpans();
                }}
              />
            </label>
            {excessive && (
              <p role="alert">Reduce the table to 8,000 rows, 80 columns and 25,000 cells.</p>
            )}
            {!excessive && rows.length > 1 && (
              <details>
                <summary>{t('Header rows and merged cells')}</summary>
                <label>
                  Freeze header rows
                  <select
                    value={depth}
                    onChange={(e) => {
                      setDepth(+e.target.value);
                      skipSpan([]);
                      saved('');
                    }}
                  >
                    {Array.from({ length: Math.min(rows.length, 6) }, (_, i) => (
                      <option key={i} value={i}>
                        {i || 'None'}
                      </option>
                    ))}
                  </select>
                </label>
                {depth > 0 && (
                  <>
                    <p>Check each suggested merge. Only empty cells to the right are included.</p>
                    {!spans.length && <p>No merge candidates.</p>}
                    {spans.map(({ r, first, last }, i) => (
                      <label key={i}>
                        <input
                          type="checkbox"
                          checked={!omitSpan.includes(i)}
                          onChange={(e) => {
                            skipSpan(
                              e.target.checked ? omitSpan.filter((j) => j !== i) : [...omitSpan, i],
                            );
                            saved('');
                          }}
                        />
                        Row {r + 1}, columns {first + 1}–{last + 1} · {rows[r][first]}
                      </label>
                    ))}
                  </>
                )}
              </details>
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
            <p>{rows.length} rows · Check the first 60 against the scan.</p>
            <button
              disabled={excessive || !value.trim()}
              onClick={() => downloadRows(rows, 'Reviewed OCR table')}
            >
              {t('Download CSV')}
            </button>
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
