import { asTabs } from './tableInput';
import TableSource from './TableSource';
import { incomingRows } from './incoming';
import RowAudit from './RowAudit';
import { useEffect, useRef, useState, useMemo } from 'react';
import { type FileInfo, downloadFile, getFile, createTextFile } from '../../lib/storage';
import { useWords } from '../../lib/locale';
import { workerRequest } from '../converter/worker';
import { records } from './mergeBatch';
import RangeSource from './RangeSource';
export default function MergeProjects({
  list,
  id,
  name,
  clean,
}: {
  list: FileInfo[];
  id: string;
  name: string;
  clean: boolean;
}) {
  const t = useWords(),
    [text, edit] = useState(''),
    [office, format] = useState(true),
    [allowBlank, allow] = useState(false),
    [busy, lock] = useState(false),
    [msg, say] = useState(''),
    [output, save] = useState<{ blob: Blob; key: string }>();
  const key = JSON.stringify([id, name, clean]),
    ready = output?.key === key ? output.blob : undefined;
  const current = useRef<AbortController>();
  useEffect(() => () => current.current?.abort(), []);
  const preview = useMemo(() => {
    try {
      return records(text, allowBlank);
    } catch (e) {
      return e instanceof Error ? e.message : 'Check the table.';
    }
  }, [text, allowBlank]);
  function reset() {
    say('');
    save(undefined);
  }
  function applyRows(rows: string[][]) {
    const value = asTabs(rows, 200000);
    records(value, allowBlank);
    reset();
    edit(value);
  }
  async function generate() {
    const ctrl = new AbortController();
    current.current = ctrl;
    lock(true);
    say('Checking template…');
    save(undefined);
    try {
      const f = await getFile(id);
      if (!f) throw Error('Select a saved project first.');

      const result = await workerRequest<ArrayBuffer>(
        () => new Worker(new URL('./merge.worker.ts', import.meta.url), { type: 'module' }),
        { template: { name: f.name, blob: f.blob }, name, clean, text, office, allowBlank },
        ctrl.signal,
        say,
      );
      ctrl.signal.throwIfAborted();
      save({ blob: new Blob([result], { type: 'application/zip' }), key });
      say('Ready. The ZIP includes all records and is unencrypted.');
    } catch (e) {
      say(
        ctrl.signal.aborted
          ? 'Cancelled.'
          : e instanceof Error
            ? e.message
            : 'Cannot create copies.',
      );
    } finally {
      lock(false);
    }
  }
  return (
    <details>
      <summary>{t('Create a batch from rows')}</summary>
      <p>
        Use the selected template and project name above. Paste tab-separated rows with exact field
        names on the first line. Each row produces a numbered copy. This uses the table below
        instead of single-project values. Check any private content before sharing.
      </p>
      <fieldset disabled={busy}>
        <TableSource load={(v) => applyRows(incomingRows(v.raw, v.csv))} />
        <RangeSource
          list={list}
          apply={(s) => {
            reset();
            edit(s);
          }}
        />
        <label>
          {t('Batch records')}
          <textarea
            aria-label={t('Batch records')}
            rows={5}
            maxLength={200000}
            value={text}
            placeholder={'Name\tCity\nAda\tPune'}
            onChange={(e) => {
              reset();
              edit(e.target.value);
            }}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={allowBlank}
            onChange={(e) => {
              reset();
              allow(e.target.checked);
            }}
          />
          Allow empty values
        </label>
        <label>
          Batch format
          <select
            value={office ? 'office' : 'native'}
            onChange={(e) => {
              reset();
              format(e.target.value === 'office');
            }}
          >
            <option value="office">DOCX, XLSX or PPTX</option>
            <option value="native">Editable OpenDesk projects</option>
          </select>
        </label>
        {text &&
          (typeof preview === 'string' ? (
            <p role="alert">{preview}</p>
          ) : (
            <>
              <RowAudit
                subset
                action={{ label: t('Use for batch'), apply: applyRows }}
                rows={text
                  .replace(/\r\n?/g, '\n')
                  .replace(/\n+$/, '')
                  .split(/\r?\n/)
                  .map((line) => line.split('\t'))}
                header={1}
              />
              <p>{preview.length} records · Preview of the first three</p>
              {preview.slice(0, 3).map((row, i) => (
                <details key={i}>
                  <summary>
                    {name} {String(i + 1).padStart(2, '0')}
                  </summary>
                  {Array.from(row, ([k, v]) => (
                    <p key={k}>
                      {k} · {v || '(empty)'}
                    </p>
                  ))}
                </details>
              ))}
            </>
          ))}
        <button
          disabled={!id || !name.trim() || typeof preview === 'string'}
          onClick={() => void generate()}
        >
          {t('Prepare batch')}
        </button>
      </fieldset>
      {busy && <button onClick={() => current.current?.abort()}>Cancel batch</button>}
      <p role="status">{msg}</p>
      {ready && (
        <button
          className="main"
          onClick={() =>
            downloadFile({
              ...createTextFile('Projects.zip'),
              blob: ready,
              type: ready.type,
              size: ready.size,
            })
          }
        >
          {t('Download projects')}
        </button>
      )}
    </details>
  );
}
