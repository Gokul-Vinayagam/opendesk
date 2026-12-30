import Passages from './Passages';
import NumberReview from './NumberReview';
import Phrases from './Phrases';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { fileRoute } from '../../lib/fileRoute';
import type { SourceResult } from './researchFiles';
export default function ResearchOutput({ rows }: { rows: SourceResult[] }) {
  const [busy, lock] = useState(false),
    [msg, say] = useState(''),
    [path, open] = useState('');
  async function save(format: 'Writer' | 'Sheets' | 'Slides', selection = rows) {
    open('');
    say('Saving…');
    lock(true);
    try {
      const { exportResearch } = await import('./researchFiles');
      const f = await exportResearch(selection, format);
      open(fileRoute(f));
      say('Saved ' + f.name);
    } catch (e) {
      say(e instanceof Error ? e.message : 'Check storage space.');
    } finally {
      lock(false);
    }
  }
  return (
    <div>
      <p>
        Save the displayed results from {rows.length} readable sources. Presentations include the
        full text in speaker notes.
      </p>
      <Passages rows={rows} busy={busy} save={save} />
      {rows.length > 1 && (
        <>
          <Phrases rows={rows} />
          <NumberReview rows={rows} />
        </>
      )}
      <div className="actions">
        {(['Writer', 'Sheets', 'Slides'] as const).map((format) => (
          <button key={format} disabled={busy} onClick={() => void save(format)}>
            Save research to {format}
          </button>
        ))}
      </div>
      <span role="status">{msg}</span>
      {path && (
        <>
          {' '}
          ·{' '}
          <Link target="_blank" rel="noopener" to={path}>
            Open research notes
          </Link>
        </>
      )}
    </div>
  );
}
