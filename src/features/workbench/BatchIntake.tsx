import VersionText from './VersionText';
import { useEffect, useRef, useState } from 'react';
import { useWords } from '../../lib/locale';
import { downloadRows } from '../../lib/csvCopy';
import { listCards, type FileInfo } from '../../lib/storage';
import { inspectFiles, saveCandidate, available, type Intake } from './intake';
export default function BatchIntake({
  remote,
  refresh,
}: {
  remote: File[];
  refresh: (s: FileInfo[]) => void;
}) {
  const [items, show] = useState<Intake[]>([]),
    [selected, select] = useState(new Set<number>()),
    [message, say] = useState(''),
    [busy, lock] = useState(false);
  const t = useWords(),
    controller = useRef<AbortController>();
  useEffect(() => () => controller.current?.abort(), []);
  async function run(files?: File[]) {
    const ctrl = new AbortController();
    controller.current = ctrl;
    lock(true);
    try {
      if (files) {
        show([]);
        select(new Set());
        const result = await inspectFiles(files, ctrl.signal, say);
        show(result);
        say(result.filter(available).length + ' available to copy. Select the versions to keep.');
      } else {
        const next = items.slice();
        for (const i of selected) {
          ctrl.signal.throwIfAborted();
          say('Saving ' + next[i].name);
          try {
            const saved = await saveCandidate(next[i], ctrl.signal);
            next[i] = { ...next[i], status: 'Saved', detail: saved.name };
          } catch (e) {
            ctrl.signal.throwIfAborted();
            next[i] = {
              ...next[i],
              status: 'Blocked',
              detail: e instanceof Error ? e.message : 'Could not save.',
            };
          }
          show(next.slice());
        }
        say('Review the results below. Only rows marked Saved were added.');
      }
    } catch (e) {
      say(
        ctrl.signal.aborted
          ? 'Stopped. Completed copies are kept.'
          : e instanceof Error
            ? e.message
            : 'Check your files.',
      );
    } finally {
      if (!files) {
        select(new Set());
        try {
          refresh(await listCards());
        } catch {
          say('Reopen the workspace to refresh saved files.');
        }
      }
      lock(false);
    }
  }
  return (
    <details>
      <summary>{t('Review multiple files')}</summary>
      <p>
        Compare names and contents with saved files. Choose up to 30 files, 60 MB each or 30 MB for
        OpenDesk projects, 120 MB combined. Snapshot names are checked against their contents.
        Projects get new IDs. Linked attachments must already be present. Existing files stay
        unchanged.
      </p>
      <fieldset disabled={busy}>
        <label>
          {t('Choose files to compare')}
          <input
            type="file"
            multiple
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              if (files.length) void run(files);
              e.target.value = '';
            }}
          />
        </label>
        {!!remote.length && (
          <button type="button" onClick={() => void run(remote.slice(0, 30))}>
            Check newest {Math.min(remote.length, 30)} folder files
          </button>
        )}
        {items.length > 0 && (
          <>
            <div style={{ maxHeight: 300, overflow: 'auto', overflowWrap: 'anywhere' }}>
              {items.map((r, i) => (
                <div key={i} style={{ paddingBlock: 6 }}>
                  <label>
                    {available(r) && (
                      <input
                        type="checkbox"
                        checked={selected.has(i)}
                        onChange={(e) => {
                          const s = new Set(selected);
                          if (e.target.checked) s.add(i);
                          else s.delete(i);
                          select(s);
                        }}
                      />
                    )}
                    {r.source.name} · {r.status} {r.detail}
                  </label>
                  {r.status === 'Different copy' && r.localId && (
                    <VersionText
                      id={r.localId}
                      hash={r.hash}
                      input={{
                        name: r.name,
                        size: r.source.size,
                        arrayBuffer: () => r.source.arrayBuffer(),
                      }}
                    />
                  )}
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                select(new Set(items.flatMap((r, i) => (r.status === 'New' ? [i] : []))))
              }
            >
              Select only new files
            </button>
            <button type="button" disabled={!selected.size} onClick={() => void run()}>
              {t('Save selected copies')} ({selected.size})
            </button>
            <button
              type="button"
              onClick={() =>
                downloadRows(
                  [
                    ['Source', 'Bytes', 'SHA-256', 'Status', 'Details'],
                    ...items.map((r) => [
                      r.source.name,
                      String(r.source.size),
                      r.hash,
                      r.status,
                      r.detail ?? '',
                    ]),
                  ],
                  'Import review',
                )
              }
            >
              Download import report
            </button>
          </>
        )}
      </fieldset>
      {busy && (
        <button type="button" onClick={() => controller.current?.abort()}>
          Stop after current file
        </button>
      )}
      <p role="status">{message}</p>
    </details>
  );
}
