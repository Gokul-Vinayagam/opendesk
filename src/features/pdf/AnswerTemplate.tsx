import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { FormField } from './studioTypes';
import { useWords } from '../../lib/locale';
export default function AnswerTemplate({ fields }: { fields: FormField[] }) {
  const [prefill, set] = useState(false),
    [status, say] = useState(''),
    [busy, lock] = useState(false),
    [saved, link] = useState('');
  const t = useWords();
  return (
    <details>
      <summary>{t('Create answers workbook')}</summary>
      <p>
        Use the first row for exact field names. Gold marks required fields. Header comments explain
        options. Fill rows 2–51 and choose this workbook under Fill from a saved workbook. Save the
        blank PDF separately for batch use.
      </p>
      <label>
        <input type="checkbox" checked={prefill} onChange={(e) => set(e.target.checked)} />
        Include current answers in row 2
      </label>
      <button
        disabled={busy}
        onClick={async () => {
          lock(true);
          link('');
          say('');
          try {
            const { answerBook } = await import('./answerBook');
            const { saveBook } = await import('../sheets/model');
            const file = await saveBook(answerBook(fields, prefill));
            link(file.id);
            say('Form answers saved on this device.');
          } catch (e) {
            say(e instanceof Error ? e.message : 'Could not create the answers workbook.');
          } finally {
            lock(false);
          }
        }}
      >
        {t('Create answers workbook')}
      </button>
      <p role="status">{status}</p>
      {saved && (
        <Link target="_blank" rel="noopener" to={'/sheets/?id=' + saved}>
          Open answers workbook
        </Link>
      )}
    </details>
  );
}
