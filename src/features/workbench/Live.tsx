import Presence from './Presence';
import { useState, useRef, useEffect } from 'react';
import { getSetting, updateSetting, importFiles } from '../../lib/storage';
import { Link } from 'react-router-dom';
import { latestNotes, mergeNotes, type Revision } from './notes';
import RoomFile from './RoomFile';
import Peer from './Peer';
const read = (raw?: string) => mergeNotes(JSON.parse(raw ?? '[]') as Revision[]);
export default function Live() {
  const [room, name] = useState('Team'),
    [author, user] = useState('Me'),
    [key, join] = useState('');
  return (
    <>
      <p>
        Post and revise notes together. Tabs in this browser share a named room. Pair a second
        device manually if needed. Simultaneous revisions appear separately.
      </p>
      <div className="pair">
        <label>
          Room
          <input
            disabled={!!key}
            value={room}
            maxLength={48}
            onChange={(e) => name(e.target.value)}
          />
        </label>
        <label>
          Your name
          <input
            disabled={!!key}
            value={author}
            maxLength={40}
            onChange={(e) => user(e.target.value)}
          />
        </label>
      </div>
      {key ? (
        <Room room={key} author={author.trim()} leave={() => join('')} />
      ) : (
        <button
          className="main"
          disabled={!room.trim() || !author.trim()}
          onClick={() => join('notes-v1-' + room.trim())}
        >
          Open room
        </button>
      )}
    </>
  );
}
function Room({ room, author, leave }: { room: string; author: string; leave: () => void }) {
  const [data, set] = useState<Revision[]>([]),
    [draft, type] = useState(''),
    [parent, edit] = useState(''),
    [issue, warn] = useState(''),
    [id, saved] = useState(''),
    [busy, lock] = useState(false);
  const channel = useRef<BroadcastChannel>(),
    version = useRef(0);
  useEffect(() => {
    const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(room) : undefined;
    channel.current = bc;
    const load = async () => {
      const v = ++version.current;
      try {
        const notes = read(await getSetting(room));
        if (v === version.current) set(notes);
      } catch {
        warn('Unable to load room. Check local storage.');
      }
    };
    void load();
    if (bc) bc.onmessage = () => void load();
    const timer = bc ? undefined : setInterval(() => void load(), 2500);
    return () => {
      version.current = -1;
      bc?.close();
      channel.current = undefined;
      clearInterval(timer);
    };
  }, [room]);
  async function commit(r: Revision | Revision[], own = false) {
    if (own) lock(true);
    try {
      const next = await updateSetting(room, (raw) =>
        JSON.stringify(mergeNotes(read(raw), Array.isArray(r) ? r : [r])),
      );
      version.current++;
      set(read(next));
      channel.current?.postMessage('refresh');
      if (Array.isArray(r)) warn('Merged room file.');
      if (own) {
        type('');
        edit('');
        warn('');
      }
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Could not update room.');
    } finally {
      if (own) lock(false);
    }
  }
  const active = latestNotes(data);
  return (
    <>
      <div className="actions">
        <button onClick={leave} disabled={busy || !!draft}>
          Leave room
        </button>
        <button
          disabled={!active.length}
          onClick={() =>
            void importFiles([
              new File(
                [active.map((r) => r.author + ' · ' + r.body).join('\n\n')],
                'Meeting notes.txt',
                { type: 'text/plain' },
              ),
            ])
              .then(([f]) => saved(f.id))
              .catch(() => warn('Could not save a text copy.'))
          }
        >
          Save snapshot
        </button>
        {id && <Link to={'/writer/?source=' + id}>Open snapshot in Writer</Link>}
      </div>
      <Presence room={room} author={author} typing={!!draft} />
      <RoomFile data={data} merge={(changes) => void commit(changes)} />
      <Peer data={data} receive={(r) => void commit(r)} />
      <p>
        Posts save locally. A paired device receives every revision. Unposted drafts are temporary.
      </p>
      <div className="pair">
        <div>
          <label>
            {parent ? 'Revise note' : 'New note'}
            <textarea
              rows={5}
              maxLength={4000}
              disabled={busy}
              value={draft}
              onChange={(e) => type(e.target.value)}
            />
          </label>
          <div className="actions">
            <button
              className="main"
              disabled={busy || !draft.trim()}
              onClick={() =>
                void commit({ id: crypto.randomUUID(), parent, body: draft, author }, true)
              }
            >
              {parent ? 'Save revision' : 'Post note'}
            </button>
            {(parent || draft) && (
              <button
                disabled={busy}
                onClick={() => {
                  edit('');
                  type('');
                }}
              >
                Discard draft
              </button>
            )}
          </div>
          {issue && <p role="alert">{issue}</p>}
          <details>
            <summary>Revision history ({data.length})</summary>
            {data.map((r) => (
              <p key={r.id}>
                {r.author} · {r.body || 'Removed'}
              </p>
            ))}
          </details>
        </div>
        <div aria-live="polite">
          {active.length === 0 && <p>No posts yet.</p>}
          {active.map((r) => (
            <div className="item" key={r.id}>
              <strong>{r.author}</strong>
              <p style={{ whiteSpace: 'pre-wrap' }}>{r.body}</p>
              <div className="actions">
                <button
                  disabled={busy || !!draft}
                  onClick={() => {
                    edit(r.id);
                    type(r.body);
                  }}
                >
                  Revise
                </button>
                <button
                  disabled={busy || !!draft}
                  onClick={() =>
                    void commit({ id: crypto.randomUUID(), parent: r.id, body: '', author }, true)
                  }
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
