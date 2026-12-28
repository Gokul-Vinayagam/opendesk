import { useState, useEffect } from 'react';
import { listCards, type FileInfo } from '../../lib/storage';
import { readable, extract } from './source';
export default function DraftSource({ append }: { append: (value: string) => void }) {
  const [files, set] = useState<FileInfo[]>([]),
    [id, select] = useState(''),
    [text, preview] = useState(''),
    [error, say] = useState('');
  useEffect(() => {
    void listCards()
      .then((rows) => set(rows.filter(readable)))
      .catch(() => say('Cannot read library.'));
  }, []);
  useEffect(() => {
    const c = new AbortController();
    if (id)
      void extract(id, c.signal)
        .then((s) => {
          if (!c.signal.aborted) preview(s);
        })
        .catch((e) => {
          if (!c.signal.aborted) say(e.message);
        });
    return () => c.abort();
  }, [id]);
  return (
    <details>
      <summary>Bring a document into this draft</summary>
      <p>
        Preview and edit the extracted text before sharing. Everyone connected can see additions in
        the permanent history.
      </p>
      <select
        aria-label="Draft source"
        value={id}
        onChange={(e) => {
          preview('');
          say('');
          select(e.target.value);
        }}
      >
        <option value="">Select a local file</option>
        {files.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name}
          </option>
        ))}
      </select>
      {id && (
        <>
          <textarea
            aria-label="Preview before sharing"
            rows={5}
            value={text}
            onChange={(e) => preview(e.target.value)}
          />
          <button
            disabled={!text.trim()}
            onClick={() => {
              try {
                append(text);
                select('');
                preview('');
                say('');
              } catch (e) {
                say(e instanceof Error ? e.message : 'Unable to append.');
              }
            }}
          >
            Append and share text
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
