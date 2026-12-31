import DraftHistory from './DraftHistory';
import SharedTable from './SharedTable';
import DraftSource from './DraftSource';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getSetting, updateSetting, importFiles } from '../../lib/storage';
import { combine, revise, type Edit } from './draft';
import Presence from './Presence';
import Peer from './Peer';
import DraftFolder from './DraftFolder';
export default function DraftRoom() {
  const [params] = useSearchParams();
  const [room, name] = useState(() => params.get('room')?.slice(0, 48) || 'Team'),
    [author, user] = useState('Me'),
    [open, join] = useState(false);
  return (
    <>
      <p>
        Write together in plain text. Use the same draft name in another tab or connect a trusted
        peer. Changes merge by character. Deleted text remains in the shared history.
      </p>
      <div className="pair">
        <label>
          Draft name
          <input
            maxLength={48}
            disabled={open}
            value={room}
            onChange={(e) => name(e.target.value)}
          />
        </label>
        <label>
          Display name
          <input
            maxLength={40}
            disabled={open}
            value={author}
            onChange={(e) => user(e.target.value)}
          />
        </label>
      </div>
      {open ? (
        <Pad room={'draft-v1:' + room.trim()} author={author.trim()} leave={() => join(false)} />
      ) : (
        <button
          className="main"
          disabled={!room.trim() || !author.trim()}
          onClick={() => join(true)}
        >
          Open shared draft
        </button>
      )}
    </>
  );
}
const read = (raw?: string) => JSON.parse(raw ?? '[]') as Edit[];
function Pad({ room, author, leave }: { room: string; author: string; leave: () => void }) {
  const [data, set] = useState(() => combine()),
    [status, say] = useState('Opening…'),
    [issue, warn] = useState(''),
    [ready, enable] = useState(false),
    [saved, link] = useState(''),
    [dirty, mark] = useState(false);
  const state = useRef(data),
    channel = useRef<BroadcastChannel>(),
    input = useRef<HTMLTextAreaElement>(null),
    pending = useRef(0);
  function accept(edits: Edit[]) {
    const before = state.current;
    const next = combine(before.edits, edits);
    if (before.edits.length === next.edits.length) return false;
    state.current = next;
    set(next);
    link('');
    const area = input.current;
    if (area && document.activeElement === area && area.value === before.text) {
      const pos = area.selectionStart;
      const left = before.keys[Array.from(before.text.slice(0, pos)).length - 1];
      const i = next.keys.indexOf(left);
      const caret =
        left === undefined
          ? 0
          : i === -1
            ? Math.min(pos, next.text.length)
            : Array.from(next.text)
                .slice(0, i + 1)
                .join('').length;
      requestAnimationFrame(() => {
        if (area.value === next.text) area.setSelectionRange(caret, caret);
      });
    }
    return true;
  }
  useEffect(() => {
    let live = true;
    const bc = typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel(room);
    channel.current = bc;
    const reload = () =>
      void getSetting(room)
        .then((raw) => {
          if (live) {
            accept(read(raw));
            enable(true);
            say('Saved locally');
          }
        })
        .catch(() => warn('Unable to load the local history.'));
    reload();
    if (bc) bc.onmessage = reload;
    const timer = bc ? undefined : setInterval(reload, 3000);
    return () => {
      live = false;
      clearInterval(timer);
      bc?.close();
      channel.current = undefined;
    };
  }, [room]);
  function persist() {
    const seq = ++pending.current;
    const current = state.current.edits;
    say('Saving…');
    mark(true);
    void updateSetting(room, (raw) => JSON.stringify(combine(read(raw), current).edits))
      .then((raw) => {
        channel.current?.postMessage('refresh');
        accept(read(raw));
        if (seq === pending.current) {
          mark(false);
          say('Saved locally');
        }
      })
      .catch(() => warn('Local save failed. Save a text copy before leaving.'));
  }
  function receive(batch: Edit[]) {
    try {
      if (accept(batch)) persist();
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Cannot merge.');
      throw e;
    }
  }
  async function save(version?: string) {
    try {
      const [f] = await importFiles([
        new File(
          [version ?? state.current.text],
          version === undefined ? 'Shared draft.txt' : 'Draft version.txt',
          { type: 'text/plain' },
        ),
      ]);
      link(f.id);
    } catch {
      warn('Cannot save a copy. Check available space.');
    }
  }
  return (
    <>
      <div className="actions">
        <button
          disabled={dirty && !issue}
          onClick={() => {
            if (!dirty || confirm('Unsaved edits will be lost. Leave?')) leave();
          }}
        >
          Leave draft
        </button>
        <button disabled={!data.text} onClick={() => void save()}>
          Save a text copy
        </button>
        {saved && <Link to={'/writer/?source=' + saved}>Open in Writer</Link>}
      </div>
      {ready && (
        <DraftSource
          append={(value) => {
            const before = state.current;
            receive([revise(before, [before.text, value].filter(Boolean).join('\n\n'), author)]);
          }}
        />
      )}
      {ready && (
        <SharedTable
          text={data.text}
          send={(text) => {
            if (state.current.text !== data.text)
              throw Error('The draft changed. Review the latest values and try again.');
            receive([revise(state.current, text, author)]);
          }}
        />
      )}
      <Presence author={author} room={'pad:' + room} typing={dirty} />
      <label>
        Shared text
        <textarea
          aria-label="Shared text"
          ref={input}
          rows={12}
          value={data.text}
          disabled={!ready}
          maxLength={50000}
          onChange={(e) => {
            try {
              const change = revise(state.current, e.target.value, author);
              warn('');
              receive([change]);
            } catch (err) {
              warn(err instanceof Error ? err.message : 'Unable to edit.');
            }
          }}
        />
      </label>
      <p role="status">
        {status} · {data.edits.length.toLocaleString()} edits · {data.text.length.toLocaleString()}{' '}
        characters{data.edits.length ? ' · Last edit by ' + data.edits.at(-1)?.author : ''}
      </p>
      {ready && data.edits.length > 0 && (
        <DraftHistory
          data={data}
          author={author}
          save={(v) => void save(v)}
          apply={(base, undo) => {
            if (state.current !== base) throw Error('The draft changed. Preview again.');
            receive([undo]);
          }}
        />
      )}
      {issue && <p role="alert">{issue}</p>}
      {ready && (
        <>
          <Peer kind="draft" data={data.edits} receive={(e) => receive([e])} />
          <DraftFolder data={data.edits} receive={receive} />
        </>
      )}
      <p>
        Up to 5,000 edits or 50,000 inserted characters including deletions. Save a copy before
        starting a new room.
      </p>
    </>
  );
}
