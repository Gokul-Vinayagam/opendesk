import { lazy } from 'react';
import { editors, onIntent } from '../../app/intent';
import { StudioTitle } from '../../components/Suite';
import { Plus, FolderOpen } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { getFile, importFiles, listCards, type FileInfo } from '../../lib/storage';
import type { Book } from './model';
import { templates, sheetsType } from './gallery';
import { sheetTask } from './client';

import './sheets.css';
const SheetEditor = lazy(editors.sheets);
export default function SheetsStudio() {
  const [params] = useSearchParams(),
    navigate = useNavigate(),
    id = params.get('id'),
    source = params.get('source');
  const [files, setFiles] = useState<FileInfo[]>([]),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null),
    controller = useRef<AbortController>(),
    imported = useRef('');
  useEffect(() => {
    if (id) return;
    void listCards()
      .then((files) => setFiles(files.filter((f) => f.type === sheetsType)))
      .catch(() => setError('Could not read local workbooks.'));
  }, [id]);
  useEffect(() => () => controller.current?.abort(), []);
  const open = async (book: Book) => {
    const { saveBook } = await import('./model');
    await saveBook(book);
    navigate('/sheets/?id=' + book.id);
  };
  const create = (name?: string) => {
    setError('');
    setBusy(true);
    void Promise.all([import('./model'), import('./templates')])
      .then(([m, t]) => open(name ? t.templateBook(name) : m.blankBook()))
      .catch(() => setError('Could not save the workbook. Free local storage and retry.'))
      .finally(() => setBusy(false));
  };
  const load = async (file: Blob, name: string, preserve: boolean) => {
    if (busy) return;
    const c = new AbortController();
    controller.current = c;
    setBusy(true);
    setError('');
    try {
      if (file.size > 30_000_000) throw new Error('Import is limited to 30 MB.');
      const book = await sheetTask<Book>(
        { mode: 'import', data: await file.arrayBuffer(), name },
        c.signal,
      );
      c.signal.throwIfAborted();
      if (preserve) await importFiles([new File([file], name, { type: file.type })]);
      await open(book);
    } catch (e) {
      setError(
        c.signal.aborted
          ? 'Import cancelled. Originals unchanged.'
          : e instanceof Error
            ? e.message
            : 'Could not import workbook.',
      );
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (!source || imported.current === source) return;
    imported.current = source;
    void getFile(source).then((file) => {
      if (file) void load(file.blob, file.name, false);
      else setError('Source file not found on this device.');
    });
  });
  if (id) return <SheetEditor key={id} id={id} />;
  return (
    <section
      className="content suite-page sheets-home"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const file = e.dataTransfer.files[0];
        if (file) void load(file, file.name, true);
      }}
    >
      <div className="suite-head">
        <StudioTitle app="sheets">
          Start a workbook or open a spreadsheet from your device.
        </StudioTitle>{' '}
        <div className="sheets-tools">
          <button
            className="primary-button"
            {...onIntent(editors.sheets)}
            disabled={busy}
            onClick={() => create()}
          >
            <Plus size={18} />
            Blank workbook
          </button>
          <button disabled={busy} onClick={() => input.current?.click()}>
            <FolderOpen size={18} />
            Open spreadsheet
          </button>
          {busy && (
            <>
              <progress aria-label="Importing workbook" />
              <button onClick={() => controller.current?.abort()}>Cancel import</button>
            </>
          )}
          <input
            ref={input}
            hidden
            type="file"
            accept=".xlsx,.xls,.ods,.csv,.tsv,.json,.opensheet"
            aria-label="Import spreadsheet"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void load(file, file.name, true);
              e.target.value = '';
            }}
          />
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      <details>
        <summary>Import compatibility and privacy</summary>
        <p>
          XLSX/XLS/ODS import cell values, supported formulas, number formats, comments and merges.
          CSV/TSV preserve text and leading zeros. XLSX also reads basic list and numeric
          validation, OpenDesk date rules, comparison fills, print areas and frozen panes. Imported
          charts, macros, drawings and advanced rules remain in the original. Originals are saved
          separately. Formula errors remain visible; external data links are blocked. Native
          OpenDesk/JSON backups retain all editor features.
        </p>
      </details>
      <h2>Start with a template</h2>
      <div className="sheets-templates" {...onIntent(editors.sheets)}>
        {Object.keys(templates).map((name) => (
          <button disabled={busy} key={name} onClick={() => create(name)}>
            <span className="template-grid" aria-hidden="true">
              {templates[name].slice(0, 5).map((row, i) => (
                <span key={i}>
                  {row.slice(0, 4).map((v, j) => (
                    <span key={j}>{String(v).startsWith('=') ? 'ƒx' : v}</span>
                  ))}
                </span>
              ))}
            </span>{' '}
            <strong>{name}</strong>
          </button>
        ))}
      </div>
      <h2>Your workbooks</h2>
      {files.length ? (
        <div className="sheet-recent" {...onIntent(editors.sheets)}>
          {files.map((f) => (
            <Link key={f.id} to={'/sheets/?id=' + f.id}>
              {f.name}
              <small>{new Date(f.updatedAt).toLocaleDateString()}</small>
            </Link>
          ))}
        </div>
      ) : (
        <p>Create a workbook or drop a spreadsheet here.</p>
      )}
    </section>
  );
}
