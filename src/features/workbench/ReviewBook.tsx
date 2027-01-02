import { useEffect, useRef, useState } from 'react';
import { useWords } from '../../lib/locale';
import { createTextFile, downloadFile } from '../../lib/storage';
import type { Report } from './auditBook';
export default function ReviewBook(report: Report) {
  const t = useWords(),
    task = useRef<AbortController>(),
    [busy, lock] = useState(false),
    [error, say] = useState('');
  useEffect(() => () => task.current?.abort(), []);
  async function save() {
    const ctrl = new AbortController();
    task.current = ctrl;
    lock(true);
    say('');
    try {
      const { sheetTask } = await import('../sheets/client');
      const result = await sheetTask<ArrayBuffer>({ mode: 'reviewBook', report }, ctrl.signal);
      ctrl.signal.throwIfAborted();
      const blob = new Blob([result], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      downloadFile({
        ...createTextFile('Checked rows.xlsx'),
        size: blob.size,
        blob,
        type: blob.type,
      });
    } catch (e) {
      if (!ctrl.signal.aborted)
        say(e instanceof Error ? e.message : 'Check the number of records.');
    } finally {
      lock(false);
    }
  }
  return (
    <div>
      <button type="button" onClick={() => (busy ? task.current?.abort() : void save())}>
        {busy ? t('Cancel') : t('Download review workbook')}
      </button>
      <p>
        Includes all checked records, even excluded rows, and rule settings. Share only with people
        who may see all values.
      </p>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
