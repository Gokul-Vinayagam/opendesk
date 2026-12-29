import { useState } from 'react';
import { Link } from 'react-router-dom';
import { fileRoute } from '../../lib/fileRoute';
import { useWords } from '../../lib/locale';
import type { SourceResult } from './researchFiles';
import { sharedPhrases } from './sharedPhrases';
export default function Phrases({ rows }: { rows: SourceResult[] }) {
  const t = useWords(),
    [results, set] = useState<ReturnType<typeof sharedPhrases>>(),
    [error, say] = useState('');
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open && !results)
          try {
            set(sharedPhrases(rows.map((r) => r.result)));
          } catch (e) {
            say(e instanceof Error ? e.message : 'Cannot compare sources.');
          }
      }}
    >
      <summary>{t('Shared phrases')}</summary>
      <p>
        Up to 30 three-word phrases found in passages from multiple files. Numbers point to the
        first matching sentence in each result.
      </p>
      {error && <p role="alert">{error}</p>}
      {results && !results.length && <p>No shared phrases in these results.</p>}
      <ol>
        {results?.map(({ phrase, sources }) => (
          <li key={phrase}>
            <strong>{phrase}</strong>
            <ul>
              {Array.from(sources, ([i, n]) => (
                <li key={i}>
                  <Link to={fileRoute(rows[i].file)} target="_blank" rel="noopener">
                    {rows[i].file.name} [{n}]
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </details>
  );
}
