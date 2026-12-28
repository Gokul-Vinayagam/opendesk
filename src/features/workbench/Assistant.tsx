import Research from './Research';
import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { listCards, importFiles, type FileInfo } from '../../lib/storage';
import { extract, readable } from './source';
import Glossary from './Glossary';
import { rankText } from './rank';
import { model, generate } from './analysis';
import { languages, proof, translator, translate } from './language';
import Extensions from './Extensions';
export default function Assistant({
  text,
  set,
  extensions,
}: {
  text: string;
  set: (s: string) => void;
  extensions: boolean;
}) {
  const [download, offer] = useState(false),
    [from, source] = useState('en'),
    [to, target] = useState('ta');
  const [list, files] = useState<FileInfo[]>([]),
    [selected, select] = useState(''),
    [ready, enable] = useState(false),
    [busy, working] = useState(false);
  const [value, result] = useState(''),
    [query, q] = useState(''),
    [id, saved] = useState(''),
    [message, say] = useState('');
  const controller = useRef<AbortController>();
  useEffect(() => {
    void listCards()
      .then((items) => files(items.filter(readable)))
      .catch(() => say('File list unavailable. Paste a selection below.'));
    void model
      ?.availability()
      .then((s) => {
        enable(s === 'available');
        offer(s === 'downloadable' || s === 'downloading');
      })
      .catch(() => enable(false));
    return () => controller.current?.abort();
  }, []);
  const output = (s: string) => {
    saved('');
    say(s ? '' : 'No matching passages. Try another term.');
    result(s);
  };
  const input = (s: string) => {
    set(s);
    result('');
    saved('');
    say('');
  };
  async function run(task: (signal: AbortSignal) => Promise<void>) {
    const c = new AbortController();
    controller.current = c;
    working(true);
    say('');
    try {
      await task(c.signal);
    } catch (e) {
      say(
        c.signal.aborted
          ? 'Cancelled.'
          : e instanceof Error
            ? e.message
            : 'Unable to complete the operation.',
      );
    } finally {
      working(false);
    }
  }
  return (
    <>
      <p>
        Paste text or load readable passages from a local file. The source stays unchanged. Text in
        this panel is temporary.
      </p>
      <div className="actions">
        <select
          aria-label="Source file"
          disabled={busy}
          value={selected}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">Choose a file</option>
          {list.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
        <button
          disabled={!selected || busy}
          onClick={() => void run(async (signal) => input(await extract(selected, signal)))}
        >
          {text ? 'Replace input from file' : 'Load text'}
        </button>
        {busy && <button onClick={() => controller.current?.abort()}>Cancel</button>}
      </div>
      {!extensions && list.length > 0 && <Research list={list} />}
      <div className="pair">
        <div>
          <label>
            Source text
            <textarea
              rows={9}
              disabled={busy}
              maxLength={200000}
              placeholder="Paste a report, notes or a list…"
              value={text}
              onChange={(e) => input(e.target.value)}
            />
          </label>
          {!extensions && (
            <>
              <label>
                Question or keywords
                <input maxLength={500} value={query} onChange={(e) => q(e.target.value)} />
              </label>
              <div className="actions">
                {['Summarize', 'Find passages', 'Topics', 'Action items', 'Prepare brief'].map(
                  (label, i) => (
                    <button
                      key={label}
                      className={i === 0 ? 'main' : ''}
                      disabled={busy || !text.trim() || (i === 1 && !query.trim())}
                      onClick={() =>
                        void run(async (signal) => output(await rankText(text, query, i, signal)))
                      }
                    >
                      {label}
                    </button>
                  ),
                )}
                <button disabled={busy || !text.trim()} onClick={() => output(proof(text))}>
                  Suggest English corrections
                </button>
                {download && model && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      void run(async (signal) => {
                        say('Preparing device AI. The browser may download a large model.');
                        if (!model) return;
                        const session = await model.create({ signal });
                        session.destroy();
                        enable(true);
                        offer(false);
                        say('Device AI ready.');
                      })
                    }
                  >
                    Download browser AI model
                  </button>
                )}
                {ready && (
                  <button
                    disabled={busy || !text.trim()}
                    onClick={() =>
                      void run(async (signal) =>
                        output(await generate(text, query || 'Summarize the main points.', signal)),
                      )
                    }
                  >
                    Ask device AI
                  </button>
                )}
              </div>
              <Glossary text={text} busy={busy} output={output} />
              {translator && (
                <details>
                  <summary>Translate on device</summary>
                  <p>Your browser may download language packs. Supported pairs vary by device.</p>
                  <div className="actions">
                    {[from, to].map((v, i) => (
                      <label key={i}>
                        {i ? 'To' : 'From'}
                        <select value={v} onChange={(e) => (i ? target : source)(e.target.value)}>
                          {Object.entries(languages).map(([code, label]) => (
                            <option value={code} key={code}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                    <button
                      disabled={busy || !text.trim() || from === to}
                      onClick={() =>
                        void run(async (signal) => output(await translate(text, from, to, signal)))
                      }
                    >
                      Translate
                    </button>
                  </div>
                </details>
              )}
              <p>
                Review suggested corrections. They use simple English rules. Offline ranking selects
                sentences. Brackets give their position in the source. Action items use English
                cues.{' '}
                {ready
                  ? 'Device AI runs locally. Check its answers.'
                  : 'Generative answers require an installed browser model.'}
              </p>
            </>
          )}
          {extensions && <Extensions text={text} output={output} />}
        </div>
        <div>
          <label htmlFor="workbench-result">Result</label>
          <textarea
            id="workbench-result"
            rows={13}
            value={value}
            maxLength={200000}
            onChange={(e) => {
              result(e.target.value);
              saved('');
            }}
          />
          <div className="actions">
            <button
              disabled={!value || busy || !!id}
              className="main"
              onClick={() =>
                void run(async () => {
                  const [f] = await importFiles([
                    new File([value], extensions ? 'Extension result.txt' : 'Research notes.txt', {
                      type: 'text/plain',
                    }),
                  ]);
                  saved(f.id);
                })
              }
            >
              Save a text copy
            </button>
            {id && <Link to={'/writer/?source=' + id}>Open in Writer</Link>}
          </div>
          {message && <p role="status">{message}</p>}
        </div>
      </div>
    </>
  );
}
