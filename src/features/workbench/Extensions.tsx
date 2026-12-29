import RecipeBuilder from './RecipeBuilder';
import Batch from './Batch';
import { useState, useEffect, useRef } from 'react';
import { downloadFile, createTextFile, getSetting, updateSetting } from '../../lib/storage';
import { sample, parseExtension, type Extension } from './extensions';
const key = 'workbench-extensions';
const read = (raw?: string) =>
  (JSON.parse(raw ?? '[]') as Extension[]).map((ext) => parseExtension(JSON.stringify(ext)));
export default function Extensions({
  text,
  output,
}: {
  text: string;
  output: (value: string) => void;
}) {
  const [list, set] = useState<Extension[]>([]),
    [draft, write] = useState(JSON.stringify(sample, null, 2)),
    [issue, warn] = useState('');
  useEffect(() => {
    void getSetting(key)
      .then((value) => set(read(value)))
      .catch(() => warn('Could not load local extensions.'));
  }, []);
  const active = useRef<Worker>();
  const timeout = useRef<number>();
  function cancel() {
    clearTimeout(timeout.current);
    active.current?.terminate();
    active.current = undefined;
  }
  useEffect(() => cancel, [text, draft]);
  const [requested, request] = useState({ text: '', draft: '' });
  function run(raw: string) {
    cancel();
    request({ text, draft });
    warn('Running…');
    try {
      const w = new Worker(new URL('./run.worker.ts', import.meta.url), { type: 'module' });
      active.current = w;
      w.onmessage = ({ data }) => {
        if (active.current !== w) return;
        cancel();
        warn(data.error ?? '');
        if (!data.error) output(data.result);
      };
      w.onerror = () => {
        cancel();
        warn('Could not run this extension.');
      };
      timeout.current = window.setTimeout(() => {
        cancel();
        warn('Time limit exceeded.');
      }, 5000);
      if (
        raw.includes(' terms') ||
        raw.includes('saved lines') ||
        raw.includes('saved translations')
      )
        void Promise.all([
          raw.includes(' terms') ? getSetting('office-glossary') : undefined,
          raw.includes('saved lines') || raw.includes('saved translations')
            ? getSetting('translation-pairs')
            : undefined,
        ])
          .then(([terms, pairs]) => {
            if (w === active.current) w.postMessage({ text, raw, terms, pairs });
          })
          .catch(() => {
            if (w === active.current) {
              cancel();
              warn('Could not load the saved glossary.');
            }
          });
      else w.postMessage({ text, raw });
    } catch {
      cancel();
      warn('Workers unavailable.');
    }
  }
  async function update(remove?: string) {
    try {
      const raw = await updateSetting(key, (value) => {
        const existing = read(value);
        if (remove) return JSON.stringify(existing.filter((e) => e.name !== remove));
        const ext = parseExtension(draft);
        if (existing.length >= 50 || existing.some((e) => e.name === ext.name))
          throw Error('Choose a unique name and keep up to 50 extensions.');
        return JSON.stringify([...existing, ext]);
      });
      set(read(raw));
      warn('');
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Unable to update extensions.');
    }
  }
  return (
    <>
      <p>
        Build a text tool from these steps. Only listed operations can run. Language steps replace
        matching terms using the built-in dictionary and your glossary. Saved translations use exact
        pairs saved in Offline assistant.
      </p>
      <RecipeBuilder draft={draft} change={write} />
      <label>
        Extension JSON
        <textarea rows={7} value={draft} maxLength={4096} onChange={(e) => write(e.target.value)} />
      </label>
      <label>
        Import extension
        <input
          type="file"
          accept=".json"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            if (file.size > 4096) return warn('Choose up to 4 kB.');
            void file
              .text()
              .then((value) => {
                write(JSON.stringify(parseExtension(value), null, 2));
                warn('');
              })
              .catch(() => warn('Check the JSON and supported steps.'));
          }}
        />
      </label>
      <div className="actions">
        <button onClick={() => run(draft)} disabled={!text}>
          Test on text
        </button>
        <button className="main" onClick={() => void update()}>
          Install locally
        </button>
      </div>
      {issue &&
        (issue !== 'Running…' || (requested.text === text && requested.draft === draft)) && (
          <p role="alert">{issue}</p>
        )}
      <Batch draft={draft} />
      {list.map((ext) => (
        <div className="item" key={ext.name}>
          <strong>{ext.name}</strong>
          <p>{ext.steps.join(' → ')}</p>
          <div className="actions">
            <button onClick={() => run(JSON.stringify(ext))} disabled={!text}>
              Run {ext.name}
            </button>
            <button onClick={() => write(JSON.stringify(ext, null, 2))}>View JSON</button>
            <button
              onClick={() => {
                const blob = new Blob([JSON.stringify(ext, null, 2)], { type: 'application/json' });
                downloadFile({ ...createTextFile('extension.json'), blob, size: blob.size });
              }}
            >
              Export
            </button>
            <button onClick={() => void update(ext.name)}>Remove</button>
          </div>
        </div>
      ))}
    </>
  );
}
