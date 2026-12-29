import { useWords } from '../../lib/locale';
import { useState, useEffect, useRef } from 'react';
import { fileRoute } from '../../lib/fileRoute';
import { rowsOf, gridBook } from './sharedGrid';
import { Link } from 'react-router-dom';
import type { Book, Results } from '../sheets/model';
type Review = { book: Book; results: Results };
export default function FormulaReview({ text }: { text: string }) {
  const [busy, lock] = useState(false),
    [status, say] = useState(''),
    [data, review] = useState<Review>(),
    [saved, link] = useState('');
  const t = useWords();
  const current = useRef<AbortController>();
  useEffect(() => () => current.current?.abort(), []);
  async function check() {
    const controller = new AbortController();
    current.current = controller;
    lock(true);
    say('Calculating…');
    link('');
    try {
      const book = await gridBook(rowsOf(text), true);
      const { sheetTask } = await import('../sheets/client');
      const { values } = await sheetTask<{ values: Results }>(
        { mode: 'calculate', book },
        controller.signal,
      );
      review({ book, results: values });
      say('Review every formula. Only enable formulas from trusted contributors.');
    } catch (e) {
      say(e instanceof Error ? e.message : 'Calculation failed.');
    } finally {
      lock(false);
    }
  }
  async function save() {
    if (!data) return;
    lock(true);
    try {
      const { saveBook } = await import('../sheets/model');
      link(fileRoute(await saveBook(data.book)));
    } catch {
      say('Check available storage.');
    } finally {
      lock(false);
    }
  }
  return (
    <div>
      <button disabled={busy} onClick={() => void check()}>
        {t('Preview shared formulas')}
      </button>
      {status && <p role="status">{status}</p>}
      {data && (
        <>
          <div style={{ maxHeight: 220, overflow: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th>Cell</th>
                  <th>Formula</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(data.book.sheets[0].cells)
                  .filter(([, v]) => v.input.startsWith('='))
                  .map(([k, v]) => (
                    <tr key={k}>
                      <td>{k}</td>
                      <td>{v.input}</td>
                      <td>{String(data.results[data.book.sheets[0].id][k] ?? '')}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          {saved ? (
            <Link target="_blank" rel="noopener" to={saved}>
              Open formula workbook
            </Link>
          ) : (
            <button disabled={busy} onClick={() => void save()}>
              {t('Save with reviewed formulas')}
            </button>
          )}
        </>
      )}
    </div>
  );
}
