import { useWords } from '../../lib/locale';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FilePenLine } from 'lucide-react';
import { fileRoute } from '../../lib/fileRoute';
import { importFiles } from '../../lib/storage';
import type { Source } from '../slides/preserve';
const CopyEditor = lazy(() => import('../slides/PowerPointText'));
const formats =
  '.docx,.odt,.rtf,.xlsx,.xls,.ods,.csv,.tsv,.ppt,.pptx,.odp,.pdf,.txt,.md,.html,.htm,.png,.jpg,.jpeg,.webp,.opendoc,.opensheet,.openslides';

export default function OpenEditor({ refresh }: { refresh: () => Promise<void> }) {
  const t = useWords();
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const [office, setOffice] = useState<Source>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [route, setRoute] = useState('');
  const controller = useRef<AbortController>();
  useEffect(() => () => controller.current?.abort(), []);
  async function open(file: File) {
    setError('');
    setRoute('');
    const suffix = '.' + file.name.split('.').pop()?.toLowerCase();
    if (!formats.split(',').includes(suffix)) {
      setError('Choose a Word DOCX, spreadsheet, presentation, PDF, text document or image.');
      return;
    }
    const c = new AbortController();
    controller.current = c;
    setBusy(true);
    try {
      if (file.size > 30_000_000 && suffix !== '.pdf')
        throw new Error('Choose a smaller file or open it in its own editor.');
      const [original] = await importFiles([file]);
      c.signal.throwIfAborted();
      const source = '?source=' + encodeURIComponent(original.id);
      const path = fileRoute(original);
      if (/\.(docx|xlsx)$/i.test(file.name)) {
        setRoute(path);
        await refresh();
        const { loadOffice } = await import('./officeCopy');
        const copy = await loadOffice(file, c.signal);
        if (!c.signal.aborted) setOffice(copy);
      } else if (/\.(png|jpe?g|webp)$/i.test(file.name)) navigate('/ocr/' + source);
      else if (/\.(txt|md)$/i.test(file.name)) navigate('/writer/' + source);
      else navigate(path);
    } catch (e) {
      if (!c.signal.aborted)
        setError(
          e instanceof Error ? e.message : 'Could not open this file. Check available storage.',
        );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <input
        ref={input}
        hidden
        type="file"
        aria-label="Choose a file to edit"
        accept={formats}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void open(f);
        }}
      />
      <button className="primary-button" disabled={busy} onClick={() => input.current?.click()}>
        <FilePenLine size={18} />
        {busy ? 'Opening…' : t('Open and edit')}
      </button>
      {busy && <button onClick={() => controller.current?.abort()}>Cancel</button>}
      {error && (
        <div role="alert">
          {error} {route && <button onClick={() => navigate(route)}>Try full editor</button>}
        </div>
      )}
      {office && (
        <Suspense fallback={<span role="status">Opening editor…</span>}>
          <CopyEditor
            source={office}
            close={() => {
              setOffice(undefined);
              void refresh();
            }}
            fullEditor={() => navigate(route)}
          />
        </Suspense>
      )}
    </>
  );
}
