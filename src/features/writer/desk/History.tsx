import { useMemo, useState } from 'react';
import { useTools } from './context';
import { revisions, resolveRevision } from './revisions';
import { getSetting, putSetting } from '../../../lib/storage';
import { readWriter, newWriter, type WriterNode } from '../model';
import { importWriter } from '../import';
import { Link } from 'react-router-dom';
export function History() {
  const { doc, e, track, baseline, panel, work, say, ready, close } = useTools();
  const [compared, compare] = useState<WriterNode>();
  const current = e.state.doc;
  const orig = panel === 'Compare' ? compared : baseline?.body;
  const before = useMemo(() => (orig ? e.schema.nodeFromJSON(orig) : null), [orig, e]);
  const changes = useMemo(() => (before ? revisions(before, current) : []), [before, current]);
  const [pos, set] = useState(0);
  const i = Math.max(0, Math.min(pos, changes.length - 1));
  const range = changes[i];
  function resolve(accept: boolean, all = false) {
    void work(async () => {
      if (!before || !baseline) return;
      if (all) {
        if (!accept) e.commands.setContent(before.toJSON());
        await track({ ...doc, body: (accept ? current : before).toJSON() });
        say(accept ? 'All changes accepted.' : 'Restored the review checkpoint.');
      } else {
        const node = resolveRevision(before, current, range, accept);
        if (accept) await track({ ...baseline, body: node.toJSON() });
        else e.commands.setContent(node.toJSON());
      }
    });
  }
  return (
    <>
      {panel === 'Compare' ? (
        <label>
          Compare with DOCX, ODT, RTF, Markdown, TXT or HTML
          <input
            type="file"
            accept=".docx,.odt,.rtf,.txt,.html,.md"
            onChange={(v) => {
              const file = v.target.files?.[0];
              if (file)
                void work(async () => {
                  const result = await importWriter(file, new AbortController().signal);
                  compare(result.body);
                  set(0);
                  say(result.warnings.join(' '));
                });
            }}
          />
        </label>
      ) : (
        <>
          <p>
            Track text against a private checkpoint on this device. The current text is exported.
            Layout and formatting changes may be grouped.
          </p>
          {!baseline ? (
            <button
              disabled={!ready}
              onClick={() =>
                void work(async () => {
                  await track(doc);
                  close();
                })
              }
            >
              Start tracking
            </button>
          ) : (
            <button
              onClick={() =>
                void work(async () => {
                  await track();
                  close();
                })
              }
            >
              Stop and discard checkpoint
            </button>
          )}
        </>
      )}
      {before &&
        (range ? (
          <>
            <strong>
              Change {i + 1} of {changes.length}
            </strong>
            <div className="wd-diff">
              <del>{before.textBetween(range.fromA, range.toA, '\n') || '∅'}</del>
              <ins>{current.textBetween(range.fromB, range.toB, '\n') || '∅'}</ins>
            </div>
            <div className="wd-row">
              <button disabled={!i} onClick={() => set(i - 1)}>
                Previous change
              </button>
              <button disabled={i === changes.length - 1} onClick={() => set(i + 1)}>
                Next change
              </button>
              <button
                onClick={() => {
                  close();
                  e.chain()
                    .focus()
                    .setTextSelection({ from: range.fromB, to: range.toB })
                    .scrollIntoView()
                    .run();
                }}
              >
                Locate
              </button>
            </div>
            {panel !== 'Compare' && (
              <div className="wd-row">
                <button onClick={() => resolve(true)}>Accept</button>
                <button onClick={() => resolve(false)}>Reject</button>
                <button onClick={() => resolve(true, true)}>Accept all</button>
                <button onClick={() => resolve(false, true)}>Reject all</button>
              </div>
            )}
          </>
        ) : (
          <p>No pending changes.</p>
        ))}
    </>
  );
}
export function Versions() {
  const { doc, work, say } = useTools();
  const [link, set] = useState('');
  const [items, names] = useState<string[]>([]);
  const key = 'writer-checkpoints-' + doc.id;
  async function list() {
    return JSON.parse((await getSetting(key)) ?? '[]') as { time: string; data: string }[];
  }
  return (
    <>
      <p>Keep the last five manual snapshots on this device. Restore opens a new copy.</p>
      <button
        onClick={() =>
          void work(async () => {
            const data = JSON.stringify(doc);
            if (data.length > 12000000) throw Error('Snapshots support documents up to 12 MB.');
            await putSetting(
              key,
              JSON.stringify(
                [{ time: new Date().toLocaleString(), data }, ...(await list())].slice(0, 5),
              ),
            );
            names([]);
            say('Snapshot saved.');
          })
        }
      >
        Save snapshot
      </button>
      <button
        onClick={() =>
          void work(async () => {
            const rows = await list();
            names(rows.map((r) => r.time));
            if (!rows.length) say('No snapshots yet.');
          })
        }
      >
        Show snapshots
      </button>
      {items.map((time, i) => (
        <button
          key={i}
          onClick={() =>
            void work(async () => {
              const d = readWriter((await list())[i].data);
              set((await newWriter(d.name + ' restored', d.body, d.setup)).id);
            })
          }
        >
          Restore {time} as copy
        </button>
      ))}
      {link && <Link to={'/writer/?id=' + link}>Open restored copy</Link>}
    </>
  );
}
