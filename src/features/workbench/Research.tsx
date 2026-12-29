import { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import type { FileInfo } from '../../lib/storage';
import { fileRoute } from '../../lib/fileRoute';
import { extract } from './source';
import ResearchOutput from './ResearchOutput';
import { rankText } from './rank';
type Entry = { file: FileInfo; result: string; failed: boolean };
export default function Research({ list }: { list: FileInfo[] }) {
  const [ids, choose] = useState<string[]>([]),
    [question, ask] = useState(''),
    [rows, show] = useState<Entry[]>([]),
    [status, say] = useState(''),
    [busy, lock] = useState(false);
  const current = useRef<AbortController>();
  useEffect(() => () => current.current?.abort(), []);
  async function run() {
    const c = new AbortController();
    current.current = c;
    lock(true);
    show([]);
    const selected = list.filter((f) => ids.includes(f.id));
    let done = 0;
    try {
      for (const file of selected) {
        say('Reading ' + file.name + ' (' + (done + 1) + ' of ' + selected.length + ')');
        let result,
          failed = false;
        try {
          const locations: string[] = [];
          const text = await extract(file.id, c.signal, locations);
          result =
            (await rankText(text, question, question.trim() ? 5 : 4, c.signal)) ||
            'No matching passages.';
          result = result.replace(/^\[(\d+)\] .+$/gm, (line, n) =>
            locations[Number(n) - 1] ? line + ' · ' + locations[Number(n) - 1] : line,
          );
        } catch (e) {
          failed = true;
          result = e instanceof Error ? e.message : 'Could not read file.';
        }
        if (c.signal.aborted) break;
        show((prev) => [...prev, { file, result, failed }]);
        done++;
      }
      say(
        (c.signal.aborted ? 'Stopped. ' : '') +
          done +
          ' sources reviewed. Numbers refer to sentences within each source.',
      );
    } finally {
      lock(false);
    }
  }
  return (
    <details>
      <summary>Research across files</summary>
      <p>
        Choose up to 10 files. Search passages, dates and figures by keyword or leave blank for a
        separate brief from each source. Put a required phrase in quotes and add a minus sign before
        text to exclude it, such as “annual plan” -draft. Filter by type:risk, type:decision,
        type:action, type:question or type:amount. Multiple types match any of them. These filters
        use local phrase patterns. Try since:2026-01-01 and until:2026-12-31 for inclusive ISO dates
        in a passage.
      </p>
      <fieldset disabled={busy}>
        <legend>Local sources</legend>
        <div style={{ maxHeight: 180, overflow: 'auto' }}>
          {list.map((f) => (
            <label key={f.id}>
              <input
                type="checkbox"
                checked={ids.includes(f.id)}
                disabled={ids.length >= 10 && !ids.includes(f.id)}
                onChange={(e) =>
                  choose(e.target.checked ? [...ids, f.id] : ids.filter((id) => id !== f.id))
                }
              />
              {f.name}
            </label>
          ))}
        </div>
        <label>
          Research keywords
          <input maxLength={250} value={question} onChange={(e) => ask(e.target.value)} />
        </label>
        <button disabled={!ids.length} onClick={() => void run()}>
          Review sources
        </button>
      </fieldset>
      {busy && <button onClick={() => current.current?.abort()}>Stop research</button>}
      <p role="status">{status}</p>
      {!busy && rows.some((r) => !r.failed) && (
        <ResearchOutput rows={rows.filter((r) => !r.failed)} />
      )}
      {rows.map(({ file, result }) => (
        <article key={file.id}>
          <Link to={fileRoute(file)} target="_blank" rel="noopener">
            {file.name}
          </Link>
          <pre>{result}</pre>
        </article>
      ))}
    </details>
  );
}
