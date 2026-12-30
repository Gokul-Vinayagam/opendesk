import { reviewedNotes } from './reviewNotes';
import { useState } from 'react';
import { useWords } from '../../lib/locale';
import { downloadRows } from '../../lib/csvCopy';
import { fileRoute } from '../../lib/fileRoute';
import { Link } from 'react-router-dom';
import type { SourceResult } from './researchFiles';
import RowAudit from './RowAudit';
export default function Passages({
  rows,
  busy,
  save,
}: {
  rows: SourceResult[];
  busy: boolean;
  save: (format: 'Writer' | 'Sheets' | 'Slides', rows: SourceResult[]) => Promise<void>;
}) {
  const t = useWords(),
    [excluded, skip] = useState(new Set<string>()),
    [notes, annotate] = useState(new Map<string, string>()),
    [q, search] = useState('');
  const entries = rows.flatMap(({ file, result }, i) =>
    result.split('\n').flatMap((line, j) => {
      const m = /^\[(\d+)\] (.+)$/.exec(line);
      return m
        ? [{ file, sentence: m[1], passage: m[2], id: i + 1 + '-' + m[1] + '-' + (j + 1) }]
        : [];
    }),
  );
  if (!entries.length) return null;
  const data = [
    ['Reference', 'File', 'Sentence', 'Passage', 'Note'],
    ...entries
      .filter((e) => !excluded.has(e.id))
      .map((e) => [e.id, e.file.name, e.sentence, e.passage, notes.get(e.id) ?? '']),
  ];
  const selected = rows.flatMap(({ file }) => {
    const lines = entries
      .filter((e) => e.file === file && !excluded.has(e.id))
      .map((e) => {
        const note = notes.get(e.id);
        return '[' + e.sentence + '] ' + e.passage + (note ? '\nNote · ' + note : '');
      });
    return lines.length ? [{ file, result: lines.join('\n') }] : [];
  });
  return (
    <details>
      <summary>{t('Review source passages')}</summary>
      <p>
        Select passages and add notes for this review. Search filters the list only. Save or
        download your notes before closing the panel or running another search.
      </p>
      <label>
        Find passage
        <input type="search" maxLength={200} value={q} onChange={(e) => search(e.target.value)} />
      </label>
      <div style={{ maxHeight: 320, overflow: 'auto', overflowWrap: 'anywhere' }}>
        {entries
          .filter((e) =>
            [e.file.name, e.passage, notes.get(e.id) ?? ''].some((v) =>
              v.toLowerCase().includes(q.toLowerCase()),
            ),
          )
          .map((e) => (
            <fieldset key={e.id}>
              <legend>
                <label>
                  <input
                    type="checkbox"
                    checked={!excluded.has(e.id)}
                    onChange={(event) => {
                      const next = new Set(excluded);
                      if (event.target.checked) next.delete(e.id);
                      else next.add(e.id);
                      skip(next);
                    }}
                  />
                  Include {e.id}
                </label>
              </legend>
              <Link to={fileRoute(e.file)} target="_blank" rel="noopener">
                {e.file.name} [{e.sentence}]
              </Link>
              <p>{e.passage}</p>
              <label>
                Note for {e.id}
                <input
                  maxLength={500}
                  value={notes.get(e.id) ?? ''}
                  onChange={(event) => annotate(new Map(notes).set(e.id, event.target.value))}
                />
              </label>
            </fieldset>
          ))}
      </div>
      <button
        type="button"
        disabled={data.length === 1}
        onClick={() => downloadRows(data, 'Source passages')}
      >
        Download {data.length - 1} passages with notes
      </button>
      <div className="actions">
        {(['Writer', 'Sheets', 'Slides'] as const).map((format) => (
          <button
            type="button"
            key={format}
            disabled={busy || !selected.length}
            onClick={() => void save(format, selected)}
          >
            {t('Save selected passages')} · {format}
          </button>
        ))}
      </div>
      <RowAudit
        action={{
          label: t('Apply reviewed notes'),
          apply: (r) => {
            const next = reviewedNotes(data, r);
            annotate(new Map([...notes, ...next]));
          },
        }}
        rows={data}
        header={1}
      />
    </details>
  );
}
