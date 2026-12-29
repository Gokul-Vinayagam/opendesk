import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getFile, listCards, getSetting, putSetting, type FileInfo } from '../../lib/storage';
import { newWriter, writerType, type WriterNode, type PageSetup } from './model';
import { FilePlus2, FolderOpen, FileText, Search } from 'lucide-react';
import ImportReview from './ImportReview';
import TemplatePreview from './TemplatePreview';
import { templates } from './templates';
import { onIntent, editors } from '../../app/intent';
import WriterGuard from './WriterGuard';
export default function WriterLanding({ source }: { source: string | null }) {
  const navigate = useNavigate();
  const [recent, setRecent] = useState<FileInfo[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [pending, setPending] = useState<{ name: string; body: WriterNode; setup?: PageSetup }>();
  const [custom, setCustom] = useState<{ name: string; body: WriterNode }[]>([]);
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [category, setCategory] = useState('All');
  const collection = [...templates, ...custom.map((t) => ({ ...t, category: 'Custom' }))];
  const filtered = collection.filter(
    (t) =>
      (category === 'All' || t.category === category) &&
      (t.name + ' ' + t.category).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const controller = useRef<AbortController>();
  const importButton = useRef<HTMLButtonElement>(null);
  const [creating, setCreating] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    void listCards().then((files) => setRecent(files.filter((f) => f.type === writerType)));
    void getSetting('writer-templates').then((value) => {
      if (value)
        try {
          setCustom(JSON.parse(value) as typeof custom);
        } catch {
          /* Ignore damaged custom templates. */
        }
    });
    return () => controller.current?.abort();
  }, []);
  const create = async (name?: string, body?: WriterNode, setup?: PageSetup) => {
    try {
      if (creating) return;
      setCreating(true);
      const doc = await newWriter(name, body, setup);
      navigate('/writer/?id=' + doc.id);
    } catch {
      setCreating(false);
      setError('Could not create a document. Check available local storage.');
    }
  };
  const open = async (file: File) => {
    controller.current?.abort();
    const job = new AbortController();
    controller.current = job;
    setPending(undefined);
    setBusy(true);
    setError('');
    try {
      const { importWriter } = await import('./import');
      job.signal.throwIfAborted();
      const result = await importWriter(file, job.signal);
      if (job.signal.aborted) return;
      setWarnings(result.warnings);
      setPending({
        name: file.name.replace(/\.[^.]+$/, '') + ' imported',
        setup: result.setup,
        body: result.body,
      });
    } catch (e) {
      if (controller.current !== job) return;
      setError(
        job.signal.aborted
          ? 'Import cancelled. Your source is unchanged.'
          : e instanceof Error
            ? e.message
            : 'Could not import this file.',
      );
    } finally {
      if (controller.current === job) setBusy(false);
    }
  };
  useEffect(() => {
    if (source)
      void getFile(source).then((file) => {
        if (file) void open(new File([file.blob], file.name, { type: file.type }));
        else setError('The source file is no longer on this device.');
      });
  }, [source]);
  return (
    <section
      className="content writer-landing"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const file = e.dataTransfer.files[0];
        if (file) void open(file);
      }}
    >
      <div className="writer-start">
        <div>
          <h1>Writer</h1>
          <p>Open a local file or start a document.</p>
        </div>
        <div className="writer-actions">
          <button
            className="primary-button"
            {...onIntent(editors.writer)}
            onClick={() => void create()}
          >
            <FilePlus2 size={18} /> Blank document
          </button>
          <button ref={importButton} onClick={() => input.current?.click()}>
            <FolderOpen size={18} />
            Import document
          </button>
        </div>
      </div>
      <input
        ref={input}
        className="sr-only"
        type="file"
        accept=".docx,.odt,.rtf,.html,.htm,.txt,.md"
        aria-label="Import Writer document"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void open(f);
          e.target.value = '';
        }}
      />
      {busy && (
        <div role="status">
          Importing document…{' '}
          <button onClick={() => controller.current?.abort()}>Cancel import</button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {pending && (
        <ImportReview
          name={pending.name}
          warnings={warnings}
          creating={creating}
          confirm={() => void create(pending.name, pending.body, pending.setup)}
          dismiss={() => {
            setPending(undefined);
            importButton.current?.focus();
          }}
        />
      )}
      {recent.length > 0 && (
        <section className="w-recent">
          <div>
            <h2>Recent documents</h2>
            <Link to="/">All files</Link>
          </div>
          <nav aria-label="Recent Writer documents" {...onIntent(editors.writer)}>
            {recent.slice(0, showAll ? recent.length : 4).map((f) => (
              <Link key={f.id} to={'/writer/?id=' + f.id}>
                <FileText size={19} />
                <span>{f.name.replace(/\.opendoc$/, '')}</span>
              </Link>
            ))}
          </nav>
          {recent.length > 4 && (
            <button
              className="w-all-recent"
              aria-expanded={showAll}
              onClick={() => setShowAll(!showAll)}
            >
              {showAll ? 'Show fewer' : 'Show all recent documents'}
            </button>
          )}
        </section>
      )}
      <div className="w-gallery-head">
        <h2>Templates</h2>
        <label className="writer-search">
          <Search size={17} />
          <input
            aria-label="Find a template"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a template"
          />
        </label>
      </div>
      <div className="w-categories" role="group" aria-label="Template categories">
        {['All', ...new Set(collection.map((t) => t.category))].map((c) => (
          <button key={c} aria-pressed={category === c} onClick={() => setCategory(c)}>
            {c}
          </button>
        ))}
      </div>
      {!filtered.length && (
        <p role="status">No matching templates. Try another category or search.</p>
      )}
      <div className="writer-template-grid" {...onIntent(editors.writer)}>
        {filtered.map((t, i) => (
          <button
            key={t.name + i}
            className="writer-template"
            onClick={() => void create(t.name, t.body)}
          >
            <TemplatePreview body={t.body} category={t.category} />
            <strong>{t.name}</strong>
            <small>{t.category}</small>
          </button>
        ))}
      </div>
      {custom.length > 0 && (
        <button
          onClick={() => {
            void putSetting('writer-templates', '[]').then(() => setCustom([]));
          }}
        >
          Remove custom templates
        </button>
      )}
      <p className="writer-help">
        DOCX import preserves common text, lists, tables and embedded images. Complex layouts,
        tracked changes, fields and floating objects may change; import notes identify known
        limitations.
      </p>
      <WriterGuard
        pending={busy}
        flush={() => Promise.resolve()}
        cancel={() => controller.current?.abort()}
      />
    </section>
  );
}
