import { useState } from 'react';
import { Link } from 'react-router-dom';
import { fileRoute } from '../../lib/fileRoute';
import { useWords } from '../../lib/locale';
import type { SourceResult } from './researchFiles';
import { numberReview } from './numberReview';
export default function NumberReview({ rows }: { rows: SourceResult[] }) {
  const t = useWords(),
    [results, set] = useState<ReturnType<typeof numberReview>>(),
    [error, say] = useState('');
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open && !results)
          try {
            set(numberReview(rows.map((r) => r.result)));
          } catch (e) {
            say(e instanceof Error ? e.message : 'Cannot compare results.');
          }
      }}
    >
      <summary>{t('Compare reported numbers')}</summary>
      <p>
        Compare numbers in otherwise matching passages from separate files. Dates and number formats
        may account for differences. Review the source before editing. Up to 25 groups.
      </p>
      {error && <p role="alert">{error}</p>}
      {results && !results.length && <p>No different numbers in matching passages.</p>}
      <ol>
        {results?.map((group, i) => (
          <li key={i}>
            {group.map(({ source, number, text }, j) => (
              <p key={j}>
                <Link to={fileRoute(rows[source].file)} target="_blank" rel="noopener">
                  {rows[source].file.name} [{number}]
                </Link>{' '}
                · {text}
              </p>
            ))}
          </li>
        ))}
      </ol>
    </details>
  );
}
