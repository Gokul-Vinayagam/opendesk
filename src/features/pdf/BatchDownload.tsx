import RowAudit from '../workbench/RowAudit';
import { useState } from 'react';
import { useWords } from '../../lib/locale';
import { studioBytes } from './studioClient';
import { downloadFile, createTextFile } from '../../lib/storage';
import type { Studio } from './useStudio';
import type { FormValue } from './studioTypes';
export default function BatchDownload({
  batch,
  apply,
  row,
  s,
  say,
}: {
  batch: FormValue[][];
  apply: (rows: string[][]) => void;
  row: number;
  s: Studio;
  say: (v: string) => void;
}) {
  const t = useWords(),
    [combined, join] = useState(false),
    [flatten, setFlatten] = useState(false);
  const names = [...new Set(batch.flatMap((record) => record.map((v) => v.name)))];
  const answers = [
    names,
    ...batch.map((record) => {
      const values = new Map(
        record.map(({ name, value }) => [
          name,
          Array.isArray(value) ? value.join('|') : String(value),
        ]),
      );
      return names.map((name) => values.get(name) ?? '');
    }),
  ];
  return (
    <>
      <div style={{ maxHeight: 240, overflow: 'auto' }}>
        {batch.map((values, i) => (
          <details key={i}>
            <summary>
              Row {row + i} · {values.length} answers
            </summary>
            <ul>
              {values.map((v) => (
                <li key={v.name}>
                  {v.name} · {String(v.value)}
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
      <RowAudit
        subset
        action={
          batch.some((r) =>
            r.some(
              (f) =>
                Array.isArray(f.value) && f.value.some((v) => v.includes('|') || v.trim() !== v),
            ),
          )
            ? undefined
            : { label: t('Use reviewed answers'), apply }
        }
        rows={answers}
        header={1}
        offset={row - 2}
      />
      {(s.pending || s.pageDirty) && <p>Save or discard current edits first.</p>}
      <label>
        <input
          type="checkbox"
          disabled={combined}
          checked={combined || flatten}
          onChange={(e) => setFlatten(e.target.checked)}
        />
        {t('Flatten filled copies')}
      </label>
      <label>
        <input type="checkbox" checked={combined} onChange={(e) => join(e.target.checked)} />
        {t('Combine as one PDF')}
      </label>
      {combined && (
        <p>
          Includes all selected records in one file in row order. Share only with people allowed to
          see every answer.
        </p>
      )}
      {(combined || flatten) && (
        <p>
          Answers become page content. This removes fillable fields from the copies. It does not
          prevent further PDF edits.
        </p>
      )}
      <button
        disabled={s.pending || s.pageDirty || s.locked || !!s.progress}
        onClick={() =>
          void s.run(async (signal) => {
            const result = await studioBytes(
              {
                kind: 'batchForms',
                input: await s.blob.arrayBuffer(),
                rows: batch,
                start: row,
                flatten,
                combined,
              },
              signal,
            );
            signal.throwIfAborted();
            const blob = new Blob([result], {
              type: combined ? 'application/pdf' : 'application/zip',
            });
            downloadFile({
              ...createTextFile(
                combined
                  ? 'Combined-forms.pdf'
                  : flatten
                    ? 'Flattened-forms.zip'
                    : 'Filled-forms.zip',
              ),
              blob,
              size: blob.size,
              type: blob.type,
            });
            say('Download requested for ' + batch.length + ' forms.');
          })
        }
      >
        {combined ? 'Download combined PDF' : t('Download filled PDFs')}
      </button>
    </>
  );
}
