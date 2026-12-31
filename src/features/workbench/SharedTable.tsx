import FilteredCopy from './FilteredCopy';
import FormulaReview from './FormulaReview';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useWords } from '../../lib/locale';
import { fileRoute } from '../../lib/fileRoute';
import { pasteBlock, rowsOf, saveGrid } from './sharedGrid';
export default function SharedTable({
  text,
  send,
}: {
  text: string;
  send: (next: string) => void;
}) {
  const [last, remember] = useState<{ before: string; after: string }>();
  const t = useWords(),
    [open, show] = useState(false),
    [busy, lock] = useState(false),
    [msg, say] = useState(''),
    [saved, link] = useState('');
  const rows = useMemo(() => (open ? rowsOf(text) : []), [open, text]),
    cols = rows.reduce((n, r) => Math.max(n, r.length), 1);
  const invalid =
    rows.length > 100 || cols > 16 || rows.some((r) => r.some((v) => v.length > 2000));
  function change(next: string[][]) {
    try {
      const after = next.map((r) => r.join('\t')).join('\n');
      send(after);
      remember({ before: text, after });
      link('');
      say('');
    } catch (e) {
      say(e instanceof Error ? e.message : 'Edit failed.');
    }
  }
  async function save(slides: boolean, data = rows) {
    lock(true);
    say('');
    link('');
    try {
      link(fileRoute(await saveGrid(data, slides)));
    } catch (e) {
      say(e instanceof Error ? e.message : 'Check local storage.');
    } finally {
      lock(false);
    }
  }
  return (
    <details onToggle={(e) => show(e.currentTarget.open)}>
      <summary>{t('Shared table')}</summary>
      <p>
        Collaborate on this draft as a grid. Tabs separate columns and line breaks separate rows.
        Save a workbook or create one slide per row with the first cell as its title. Check text fit
        after export. Paste tab-separated cells at any position. Enter moves down and Shift+Enter
        moves up.
      </p>
      {invalid ? (
        <p>Limit the draft to 100 rows, 16 columns and 2,000 characters per cell.</p>
      ) : (
        open && (
          <>
            <div className="draft-grid">
              <table aria-label="Shared draft cells">
                <thead>
                  <tr>
                    <th scope="col">Row</th>
                    {Array.from({ length: cols }, (_, i) => (
                      <th scope="col" key={i}>
                        {String.fromCharCode(i + 65)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => (
                    <tr key={i}>
                      <th scope="row">{i + 1}</th>
                      {Array.from({ length: cols }, (_, j) => (
                        <td key={j}>
                          <input
                            maxLength={2000}
                            onPaste={(e) => {
                              const raw = e.clipboardData.getData('text/plain');
                              if (!/[\t\r\n]/.test(raw)) return;
                              e.preventDefault();
                              try {
                                const block = pasteBlock(rows, raw, i, j);
                                if (
                                  confirm(
                                    'Paste this block into the shared draft for everyone? Overlapping cells will be replaced.',
                                  )
                                )
                                  change(block);
                              } catch (err) {
                                say(
                                  err instanceof Error ? err.message : 'Cannot paste this range.',
                                );
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.nativeEvent.isComposing || e.key !== 'Enter') return;
                              e.preventDefault();
                              const next = i + (e.shiftKey ? -1 : 1);
                              const target = e.currentTarget
                                .closest('table')
                                ?.rows[next + 1]?.cells[j + 1]?.querySelector('input');
                              target?.focus();
                              target?.select();
                            }}
                            aria-label={'Draft cell ' + String.fromCharCode(65 + j) + (i + 1)}
                            value={row[j] ?? ''}
                            onChange={(e) => {
                              const next = row.slice();
                              while (next.length <= j) next.push('');
                              next[j] = e.target.value.replaceAll('\t', ' ');
                              change(rows.map((r, k) => (k === i ? next : r)));
                            }}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/(^|[\t\n])=/.test(text) && <FormulaReview key={text} text={text} />}
            <FilteredCopy
              key={cols}
              rows={rows}
              cols={cols}
              busy={busy}
              save={save}
              update={change}
            />
            <div className="actions">
              <button
                disabled={!last || last.after !== text}
                onClick={() => {
                  if (last?.after === text) {
                    change(rowsOf(last.before));
                    remember(undefined);
                  }
                }}
              >
                {t('Undo table change')}
              </button>
              {rows.length <= 16 && !/(^|[\t\n])=/.test(text) && (
                <button
                  onClick={() => {
                    if (confirm('Exchange all shared rows and columns for everyone?'))
                      change(Array.from({ length: cols }, (_, j) => rows.map((r) => r[j] ?? '')));
                  }}
                >
                  Transpose shared table
                </button>
              )}

              <button
                disabled={rows.length >= 100}
                onClick={() => change([...rows, Array(cols).fill('')])}
              >
                Add draft row
              </button>
              <button
                disabled={cols >= 16}
                onClick={() =>
                  change(rows.map((r) => r.concat(Array(cols - r.length + 1).fill(''))))
                }
              >
                Add draft column
              </button>
              <button disabled={busy} onClick={() => void save(false)}>
                {t('Save as workbook')}
              </button>
              <button disabled={busy} onClick={() => void save(true)}>
                {t('Save as presentation')}
              </button>
            </div>
          </>
        )
      )}
      {saved && (
        <Link target="_blank" rel="noopener" to={saved}>
          Open saved copy
        </Link>
      )}
      {msg && <p role="alert">{msg}</p>}
    </details>
  );
}
