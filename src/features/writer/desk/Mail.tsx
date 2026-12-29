import { useRef, useState, useEffect } from 'react';
import { workerRequest } from '../../converter/worker';
import { download } from '../../pdf/desk/convert';
import { useTools, insertText } from './context';
type Data = { sheets: string[]; keys: string[]; count: number };
export default function Mail() {
  const { doc, e, say, work, close, busy } = useTools();
  const [file, pick] = useState<File>(),
    [data, set] = useState<Data>(),
    [sheet, choose] = useState('');
  const controller = useRef<AbortController>();
  useEffect(() => () => controller.current?.abort(), []);
  function run<T>(f: File, name?: string) {
    const c = new AbortController();
    controller.current = c;
    return workerRequest<T>(
      () => new Worker(new URL('./mail.worker.ts', import.meta.url), { type: 'module' }),
      { file: f, doc, sheet: name },
      c.signal,
      say,
    );
  }
  return (
    <>
      <p>
        Insert fields like <code>{'{{Name}}'}</code> into the body, header or footer. Fields can
        span adjacent text styles. Reopen Mail merge and choose the data to generate separate DOCX
        letters. Uses formatted spreadsheet values. No email is sent.
      </p>
      <label>
        Recipient list
        <input
          type="file"
          accept=".xlsx,.xls,.csv,.tsv,.ods"
          onChange={(v) => {
            const f = v.target.files?.[0];
            set(undefined);
            pick(f);
            if (f)
              void work(async () => {
                const info = await run<Data>(f);
                set(info);
                choose(info.sheets[0]);
              });
          }}
        />
      </label>
      {data && file && (
        <>
          <label>
            Worksheet
            <select value={sheet} onChange={(v) => choose(v.target.value)}>
              {data.sheets.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          {sheet === data.sheets[0] && (
            <>
              <p>{data.count} recipients · Insert field at cursor</p>
              <div className="wd-row">
                {data.keys.map((k) => (
                  <button
                    key={k}
                    onClick={() => {
                      insertText(e, '{{' + k + '}}');
                      close();
                    }}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </>
          )}
          <button
            disabled={busy}
            onClick={() =>
              void work(async () => {
                const zip = await run<Blob>(file, sheet);
                download(zip, 'letters.zip');
                say('Letters downloaded.');
              })
            }
          >
            Download letters ZIP
          </button>
        </>
      )}
      {busy && <button onClick={() => controller.current?.abort()}>Cancel merge</button>}
    </>
  );
}
