import RowAudit from './RowAudit';
import { tableInput, type TableInput } from './tableInput';
import { incomingRows } from './incoming';
import { useState } from 'react';
import { getFile } from '../../lib/storage';
import { useWords } from '../../lib/locale';
import { differences, projectLines } from './projectText';
import { digest } from './snapshot';
type Input = { name: string; arrayBuffer: () => Promise<ArrayBuffer>; size: number };
export default function VersionText({
  id,
  input,
  hash,
}: {
  id: string;
  input: Input;
  hash?: string;
}) {
  const t = useWords(),
    [preview, show] = useState<ReturnType<typeof differences>>(),
    [busy, lock] = useState(false),
    [error, say] = useState('');
  const [tables, compareTables] = useState<{ rows: string[][]; initial: TableInput }>();
  if (
    !/\.(opendoc|opensheet|openslides|odt|rtf|txt|md|csv|tsv)$/i.test(input.name) ||
    input.size > 30000000
  )
    return null;
  async function compare() {
    compareTables(undefined);
    lock(true);
    say('');
    try {
      const local = await getFile(id);
      if (!local || !/\.(opendoc|opensheet|openslides|odt|rtf|txt|md|csv|tsv)$/i.test(local.name))
        throw Error('Check the saved file again.');
      const blob = new Blob([await input.arrayBuffer()]);
      if (hash && (await digest(blob)) !== hash)
        throw Error('File changed. Check the selection again.');
      const left = await projectLines(local),
        right = await projectLines({ name: input.name, blob });
      show(differences(left, right));
      if ([input.name, local.name].every((name) => /\.(csv|tsv)$/i.test(name))) {
        const signal = new AbortController().signal;
        const a = await tableInput(local.blob, local.name, 1, '', signal);
        const b = await tableInput(blob, input.name, 1, '', signal);
        const rows = incomingRows(a.raw, a.csv);
        if (rows.length > 1) compareTables({ rows, initial: b });
      }
    } catch (e) {
      say(e instanceof Error ? e.message : 'Could not compare text.');
    } finally {
      lock(false);
    }
  }
  return (
    <div>
      <button
        type="button"
        disabled={busy}
        aria-label={t('Compare saved text') + ' · ' + input.name}
        onClick={() => (preview ? show(undefined) : void compare())}
        aria-expanded={!!preview}
      >
        {busy ? '…' : t('Compare saved text')}
      </button>
      {error && <p role="alert">{error}</p>}
      {preview && (
        <div>
          {preview.left || preview.right ? (
            <>
              <p>
                Changed region after trimming matching lines at the beginning and end. Up to 30
                lines per version and 300 characters per line.
              </p>
              <label>
                {t('Current')} · {preview.left}
                <textarea rows={4} readOnly value={preview.local} />
              </label>
              <label>
                {t('Incoming')} · {preview.right}
                <textarea rows={4} readOnly value={preview.device} />
              </label>
            </>
          ) : (
            <p>No visible text changes.</p>
          )}
          {tables && (
            <>
              <p>
                Compare the workspace table with the incoming file below. Each first row is treated
                as headings. Export a separate copy.
              </p>
              <RowAudit rows={tables.rows} header={1} initial={tables.initial} />
            </>
          )}
          <p>Text snapshot only. Formatting and other data can differ. Reopen after changes.</p>
        </div>
      )}
    </div>
  );
}
