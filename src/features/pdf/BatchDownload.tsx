import { useWords } from '../../lib/locale';
import { studioBytes } from './studioClient';
import { downloadFile, createTextFile } from '../../lib/storage';
import type { Studio } from './useStudio';
import type { FormValue } from './studioTypes';
export default function BatchDownload({
  batch,
  row,
  s,
  say,
}: {
  batch: FormValue[][];
  row: number;
  s: Studio;
  say: (v: string) => void;
}) {
  const t = useWords();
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
      {(s.pending || s.pageDirty) && <p>Save or discard current edits first.</p>}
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
              },
              signal,
            );
            signal.throwIfAborted();
            const blob = new Blob([result], { type: 'application/zip' });
            downloadFile({
              ...createTextFile('Filled-forms.zip'),
              blob,
              size: blob.size,
              type: blob.type,
            });
            say('Download requested for ' + batch.length + ' forms.');
          })
        }
      >
        {t('Download filled PDFs')}
      </button>
    </>
  );
}
