import { zipSync } from 'fflate';
import { createTextFile, downloadFile, getSetting } from '../../lib/storage';
import { useEffect, useRef, useState } from 'react';
import { importFiles, listCards, type FileInfo } from '../../lib/storage';
import { workerRequest } from '../converter/worker';
import { parseExtension } from './extensions';
import { readable, extract } from './source';
export default function Batch({ draft }: { draft: string }) {
  const [files, set] = useState<FileInfo[]>([]),
    [selected, choose] = useState<string[]>([]),
    [output, review] = useState<File[]>([]),
    [msg, say] = useState(''),
    [busy, lock] = useState(false);
  const controller = useRef<AbortController>();
  useEffect(() => {
    void listCards()
      .then((items) => set(items.filter(readable)))
      .catch(() => say('Check local storage.'));
    return () => controller.current?.abort();
  }, []);
  async function run() {
    const c = new AbortController();
    controller.current = c;
    lock(true);
    review([]);
    try {
      const ext = parseExtension(draft);
      const terms = ext.steps.some((s) => s.endsWith(' terms'))
        ? await getSetting('office-glossary')
        : undefined;
      const copies: File[] = [];
      for (const f of files.filter((file) => selected.includes(file.id))) {
        say('Processing ' + f.name);
        const text = await extract(f.id, c.signal);
        const timer = setTimeout(() => c.abort(), 5000);
        try {
          const result = await workerRequest<string>(
            () => new Worker(new URL('./run.worker.ts', import.meta.url), { type: 'module' }),
            { text, raw: draft, terms },
            c.signal,
            () => {},
          );
          copies.push(
            new File([result], f.name + ' · ' + ext.name + '.txt', { type: 'text/plain' }),
          );
        } finally {
          clearTimeout(timer);
        }
      }
      review(copies);
      say('Review the generated file names and sizes. No originals will be changed.');
    } catch (e) {
      say(
        c.signal.aborted
          ? 'Stopped or timed out. No copies saved.'
          : e instanceof Error
            ? e.message
            : 'Cannot process files.',
      );
    } finally {
      lock(false);
    }
  }
  return (
    <details>
      <summary>Run recipe on multiple files</summary>
      <p>
        Extract the text from up to 20 files, then apply the recipe above. Copies contain text only.
        Run again if you change the recipe.
      </p>
      <div style={{ maxHeight: 240, overflow: 'auto' }}>
        {files.map((f) => (
          <label style={{ display: 'block' }} key={f.id}>
            <input
              type="checkbox"
              disabled={busy || (!selected.includes(f.id) && selected.length >= 20)}
              checked={selected.includes(f.id)}
              onChange={(e) => {
                choose(
                  e.target.checked ? [...selected, f.id] : selected.filter((id) => id !== f.id),
                );
                review([]);
              }}
            />{' '}
            {f.name}
          </label>
        ))}
      </div>
      <div className="actions">
        <button disabled={busy || !selected.length} onClick={() => void run()}>
          Prepare text copies
        </button>
        {busy && <button onClick={() => controller.current?.abort()}>Cancel batch</button>}
      </div>
      <p role="status">{msg}</p>
      {output.length > 0 && (
        <>
          <button
            disabled={busy}
            onClick={async () => {
              lock(true);
              try {
                const files: Record<string, Uint8Array> = {};
                for (const [i, f] of output.entries())
                  files[i + 1 + '-' + f.name.replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(-100)] =
                    new Uint8Array(await f.arrayBuffer());
                const blob = new Blob([zipSync(files, { level: 0 }).slice()], {
                  type: 'application/zip',
                });
                downloadFile({
                  ...createTextFile('Processed files.zip'),
                  blob,
                  type: blob.type,
                  size: blob.size,
                });
              } catch {
                say('Could not package the results. Try fewer files.');
              } finally {
                lock(false);
              }
            }}
          >
            Download results as ZIP
          </button>
          <ul>
            {output.map((file, i) => (
              <li key={i}>
                {file.name} · {file.size} bytes
              </li>
            ))}
          </ul>
          <button
            disabled={busy}
            onClick={async () => {
              lock(true);
              try {
                await importFiles(output);
                review([]);
                say('Saved ' + output.length + ' copies in All files.');
              } catch {
                say('Check All files for completed copies and available storage.');
              } finally {
                lock(false);
              }
            }}
          >
            Save prepared copies
          </button>
        </>
      )}
    </details>
  );
}
