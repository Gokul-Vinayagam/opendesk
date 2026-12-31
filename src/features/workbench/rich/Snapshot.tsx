import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useWords } from '../../../lib/locale';
import { fileRoute } from '../../../lib/fileRoute';
import { downloadFile, type StoredFile } from '../../../lib/storage';
import type { Draft } from '../draft';
import { saveSnapshot, formats, type Format } from './output';
export default function Snapshot({ data, history = false }: { data: Draft; history?: boolean }) {
  const t = useWords();
  const [format, select] = useState<Format>('Writer'),
    [status, say] = useState(''),
    [busy, lock] = useState(false),
    [error, warn] = useState('');
  const [result, show] = useState<{ file: StoredFile; base: Draft }>();
  const job = useRef<AbortController>();
  useEffect(() => () => job.current?.abort(), []);
  async function save() {
    const task = new AbortController();
    job.current = task;
    lock(true);
    warn('');
    show(undefined);
    say('Preparing…');
    try {
      const file = await saveSnapshot(
        data,
        format,
        history ? 'Draft revision' : 'Shared draft',
        task.signal,
        say,
      );
      show({ file, base: data });
      say('Saved in All files.');
    } catch (e) {
      say(task.signal.aborted ? 'Cancelled.' : '');
      if (!task.signal.aborted) warn(e instanceof Error ? e.message : 'Check workspace storage.');
    } finally {
      lock(false);
    }
  }
  return (
    <details>
      <summary>{t(history ? 'Export this revision' : 'Export formatted draft')}</summary>
      <p>Save a separate snapshot without the edit history. Check the layout after conversion.</p>
      <label>
        {t('Draft output format')}
        <select
          disabled={busy}
          value={format}
          onChange={(e) => {
            select(e.target.value as Format);
            say('');
            warn('');
            show(undefined);
          }}
        >
          {formats.map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      </label>
      {format === 'Sheets' && (
        <p>
          Tabs separate cells. Values stay literal, including formulas. Only whole-cell formatting
          carries over.
        </p>
      )}
      {format === 'Slides' && (
        <p>Headings start slides. Split long paragraphs and check the text fit.</p>
      )}
      <div className="actions">
        <button type="button" disabled={!data.text.trim() || busy} onClick={() => void save()}>
          {t('Save formatted snapshot')}
        </button>
        {busy && (
          <button type="button" onClick={() => job.current?.abort()}>
            {t('Cancel')}
          </button>
        )}
        {result && (
          <>
            <Link to={fileRoute(result.file)} target="_blank" rel="noopener">
              {result.file.name}
            </Link>
            <button type="button" onClick={() => downloadFile(result.file)}>
              {t('Download snapshot')}
            </button>
          </>
        )}
      </div>
      {status && (
        <p role="status">
          {result && result.base !== data ? 'Earlier snapshot. The draft has changed.' : status}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
