import FormatReview from './review/FormatReview';
import LineReview from './LineReview';
import RowAudit from './RowAudit';
import { tableInput, type TableInput } from './tableInput';
import { incomingRows } from './incoming';
import { useState, useEffect, useRef } from 'react';
import { getFile } from '../../lib/storage';
import { useWords } from '../../lib/locale';
import { differences, projectLines, canCompare } from './projectText';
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
  const controller = useRef<AbortController>();
  useEffect(() => () => controller.current?.abort(), []);
  const [blocks, setBlocks] = useState<{ local: string[]; device: string[] }>();
  const t = useWords(),
    [preview, show] = useState<ReturnType<typeof differences>>(),
    [busy, lock] = useState(false),
    [error, say] = useState('');
  const [tables, compareTables] = useState<{ rows: string[][]; initial: TableInput }>();
  const formatted = <FormatReview id={id} input={input} hash={hash} />;
  if (!canCompare(input)) return formatted;
  async function compare() {
    const request = new AbortController();
    controller.current = request;
    const signal = request.signal;
    compareTables(undefined);
    setBlocks(undefined);
    lock(true);
    say('');
    try {
      const local = await getFile(id);
      if (!local || !canCompare(local)) throw Error('Check the saved file again.');
      signal.throwIfAborted();
      const blob = new Blob([await input.arrayBuffer()]);
      signal.throwIfAborted();
      if (hash && (await digest(blob)) !== hash)
        throw Error('File changed. Check the selection again.');
      const left = await projectLines(local, false, signal),
        right = await projectLines({ name: input.name, blob }, false, signal);
      signal.throwIfAborted();
      if (
        [left, right].every(
          (v) => v.length <= 20000 && v.reduce((n, s) => n + s.length, 0) <= 500000,
        )
      )
        setBlocks({ local: left, device: right });
      show(differences(left, right));
      if ([input.name, local.name].every((name) => /\.(csv|tsv)$/i.test(name))) {
        const a = await tableInput(local.blob, local.name, 1, '', signal);
        const b = await tableInput(blob, input.name, 1, '', signal);
        const rows = incomingRows(a.raw, a.csv);
        if (rows.length > 1) compareTables({ rows, initial: b });
      }
    } catch (e) {
      say(
        signal.aborted
          ? 'Comparison stopped.'
          : e instanceof Error
            ? e.message
            : 'Could not compare text.',
      );
    } finally {
      lock(false);
    }
  }
  return (
    <div>
      {formatted}
      <button
        type="button"
        disabled={busy}
        aria-label={t('Compare saved text') + ' · ' + input.name}
        onClick={() => (preview ? show(undefined) : void compare())}
        aria-expanded={!!preview}
      >
        {busy ? '…' : t('Compare saved text')}
      </button>
      {busy && (
        <button type="button" onClick={() => controller.current?.abort()}>
          Stop comparison
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {preview && (
        <div>
          <p>
            Saved text snapshot only. Formatting, artwork and unsupported content can differ.
            Recheck after edits.
          </p>
          {preview.left || preview.right ? (
            <>
              {blocks && <LineReview {...blocks} />}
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
