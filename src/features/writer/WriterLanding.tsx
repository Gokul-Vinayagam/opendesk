import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getFile, listFiles, getSetting, putSetting, type StoredFile } from '../../lib/storage';
import { newWriter, writerType, type WriterNode } from './model';
import { templates } from './templates';
import { importWriter } from './import';
import WriterGuard from './WriterGuard';
export default function WriterLanding({ source }: { source: string | null }) {
  const navigate = useNavigate();
  const [recent, setRecent] = useState<StoredFile[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [pending, setPending] = useState<{ name: string; body: WriterNode }>();
  const [custom, setCustom] = useState<{ name: string; body: WriterNode }[]>([]);
  const [query, setQuery] = useState('');
  const controller = useRef<AbortController>();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    void listFiles().then((files) => setRecent(files.filter((f) => f.type === writerType)));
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
  const create = async (name?: string, body?: WriterNode) => {
    try {
      const doc = await newWriter(name, body);
      navigate('/writer/?id=' + doc.id);
    } catch {
      setError('Could not create a document. Check available local storage.');
    }
  };
  const open = async (file: File) => {
    controller.current?.abort();
    const job = new AbortController();
    controller.current = job;
    setBusy(true);
    setError('');
    try {
      const result = await importWriter(file, job.signal);
      if (job.signal.aborted) return;
      setWarnings(result.warnings);
      setPending({ name: file.name.replace(/\.[^.]+$/, '') + ' imported', body: result.body });
    } catch (e) {
      setError(
        job.signal.aborted
          ? 'Import cancelled. Your source is unchanged.'
          : e instanceof Error
            ? e.message
            : 'Could not import this file.',
      );
    } finally {
      setBusy(false);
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
      <div className="welcome-eyebrow">WRITER · LOCAL FIRST</div>
      <h1>Space for your next idea.</h1>
      <p>
        Create a document, start from a template, or import a copy. Everything stays on this device.
      </p>
      <div className="writer-actions">
        <button className="primary-button" onClick={() => void create()}>
          Blank document
        </button>
        <button onClick={() => input.current?.click()}>Import document</button>
        <Link to="/">All files</Link>
      </div>
      <input
        ref={input}
        className="sr-only"
        type="file"
        accept=".docx,.html,.htm,.txt,.md"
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
        <div className="writer-import-review">
          <h2>Import ready</h2>
          <p>
            Your original file is unchanged. Review these compatibility notes before creating an
            editable copy.
          </p>
          <ul>
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
          <button onClick={() => void create(pending.name, pending.body)}>
            Create imported copy
          </button>
          <button onClick={() => setPending(undefined)}>Dismiss import</button>
        </div>
      )}
      <label className="writer-search">
        Find a template
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Resume, report, invoice…"
        />
      </label>
      <div className="writer-template-grid">
        {[...templates, ...custom.map((t) => ({ ...t, category: 'Custom' }))]
          .filter((t) => (t.name + ' ' + t.category).toLowerCase().includes(query.toLowerCase()))
          .map((t, i) => (
            <button
              key={t.name + i}
              className="writer-template"
              onClick={() => void create(t.name, t.body)}
            >
              <span aria-hidden="true" className="writer-template-paper">
                Aa
                <span>
                  ━━━━━━
                  <br />
                  ━━━━
                  <br />
                  ━━━━━━
                </span>
              </span>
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
      <h2>Recent Writer documents</h2>
      <div className="writer-recent">
        {recent.map((f) => (
          <Link key={f.id} to={'/writer/?id=' + f.id}>
            {f.name.replace(/\.opendoc$/, '')}
          </Link>
        ))}
        {!recent.length && <p>Your saved documents will appear here.</p>}
      </div>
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
