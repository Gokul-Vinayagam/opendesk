import { useState } from 'react';
import { createTextFile, downloadFile } from '../../lib/storage';
import { mergeNotes, type Revision } from './notes';
export default function RoomFile({
  data,
  merge,
}: {
  data: Revision[];
  merge: (updates: Revision[]) => void;
}) {
  const [review, set] = useState<Revision[]>([]),
    [error, warn] = useState('');
  async function load(file: File) {
    set([]);
    warn('');
    try {
      if (file.size > 1000000) throw Error('Choose a room file up to 1 MB.');
      const parsed = JSON.parse(await file.text()) as { format: string; history: Revision[] };
      if (parsed.format !== 'opendesk-notes-1' || !Array.isArray(parsed.history))
        throw Error('Choose an OpenDesk room file.');
      const changes = mergeNotes(data, parsed.history).slice(data.length);
      set(changes);
      if (!changes.length) warn('The room already contains all these revisions.');
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Unable to read the room file.');
    }
  }
  return (
    <details>
      <summary>Transfer a room file</summary>
      <p>
        A room file contains every author and revision, including removed text. Only exchange it
        with a trusted person. Merging keeps simultaneous versions. A connected peer receives merged
        revisions too.
      </p>
      <button
        disabled={!data.length}
        onClick={() => {
          const blob = new Blob([JSON.stringify({ format: 'opendesk-notes-1', history: data })], {
            type: 'application/json',
          });
          downloadFile({ ...createTextFile('room-notes.json'), blob, size: blob.size });
        }}
      >
        Download room history
      </button>
      <label>
        Review room file
        <input
          type="file"
          accept=".json"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void load(f);
          }}
        />
      </label>
      {review.length > 0 && (
        <>
          <div style={{ maxHeight: 200, overflow: 'auto' }}>
            {review.map((r) => (
              <p key={r.id}>
                {r.author} · {r.body || 'Removed'}
              </p>
            ))}
          </div>
          <button
            onClick={() => {
              merge(review);
              set([]);
            }}
          >
            Merge {review.length} revisions
          </button>
          <button onClick={() => set([])}>Cancel import</button>
        </>
      )}
      {error && <p role="status">{error}</p>}
    </details>
  );
}
