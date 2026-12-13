import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { documentUrl } from '../../lib/documentUrl';
import {
  ArrowUpRight,
  File,
  FilePlus2,
  FolderOpen,
  Plus,
  Search,
  ShieldCheck,
  Star,
  UploadCloud,
} from 'lucide-react';
import {
  createTextFile,
  importFiles,
  listFiles,
  putFile,
  removeFile,
  type StoredFile,
} from '../../lib/storage';
import FileCard from '../../components/FileCard';
import DropZone from '../../components/DropZone';
import ConfirmDialog from '../../components/ConfirmDialog';
export default function Home({ starredOnly = false }: { starredOnly?: boolean }) {
  const [files, setFiles] = useState<StoredFile[]>([]);
  const [query, setQuery] = useState('');
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<StoredFile>();
  const [deleted, setDeleted] = useState<StoredFile>();
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const refresh = async () => setFiles(await listFiles());
  useEffect(() => {
    void listFiles().then(setFiles);
  }, []);
  const add = async (selected: FileList | File[]) => {
    if (!selected.length) return;
    setBusy(true);
    try {
      await importFiles(selected);
      await refresh();
    } finally {
      setBusy(false);
    }
  };
  const create = async () => {
    const file = createTextFile();
    await putFile(file);
    navigate(
      file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
        ? documentUrl('pdf', file.id)
        : documentUrl('file', file.id),
    );
  };
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    void add(event.dataTransfer.files);
  };
  const onInput = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) void add(event.target.files);
    event.target.value = '';
  };
  const filtered = files.filter(
    (file) =>
      (!starredOnly || file.starred) && file.name.toLowerCase().includes(query.toLowerCase()),
  );
  const toggleStar = async (file: StoredFile) => {
    await putFile({ ...file, starred: !file.starred });
    await refresh();
  };
  useEffect(() => {
    if (!deleted) return;
    const timer = window.setTimeout(() => setDeleted(undefined), 5000);
    return () => window.clearTimeout(timer);
  }, [deleted]);
  const remove = async (file: StoredFile) => {
    setPending(undefined);
    await removeFile(file.id);
    setDeleted(file);
    await refresh();
  };
  const undo = async () => {
    if (!deleted) return;
    await putFile(deleted);
    setDeleted(undefined);
    await refresh();
  };
  return (
    <div
      className="content home"
      onDragEnter={(event) => {
        if (event.dataTransfer.types.includes('Files')) setDragging(true);
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <div className="welcome-eyebrow">
        <span className="eyebrow-line" /> YOUR WORKSPACE
      </div>
      <div className="welcome-head">
        <div>
          <h1>{starredOnly ? 'Starred files' : 'Make room for ideas.'}</h1>
          <p>
            {starredOnly
              ? 'The files you want to keep close.'
              : 'A calm place for everything you create. Your files live right here, on your device.'}
          </p>
        </div>
        <button className="primary-button" onClick={() => input.current?.click()}>
          <UploadCloud size={18} /> Open files
        </button>
      </div>
      {!starredOnly && (
        <div className="action-grid">
          <button className="action-card" onClick={() => void create()}>
            <span className="action-icon cream">
              <FilePlus2 size={25} />
            </span>
            <span className="action-copy">
              <strong>New text document</strong>
              <small>Start with a blank page</small>
            </span>
            <ArrowUpRight className="action-arrow" size={18} aria-hidden="true" />
          </button>
          <button className="action-card" onClick={() => input.current?.click()}>
            <span className="action-icon mint">
              <FolderOpen size={25} />
            </span>
            <span className="action-copy">
              <strong>Open from device</strong>
              <small>Keep a copy in your workspace</small>
            </span>
            <ArrowUpRight className="action-arrow" size={18} aria-hidden="true" />
          </button>
        </div>
      )}
      <div className="section-heading">
        <div>
          <span className="section-kicker">YOUR LIBRARY</span>
          <h2>
            {starredOnly ? 'Starred' : 'Recent files'}{' '}
            <span className="count">{filtered.length}</span>
          </h2>
        </div>
        <label className="search-box">
          <Search size={17} />
          <span className="sr-only">Search files</span>
          <input
            id="file-search"
            placeholder="Search files..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </div>
      <div className="file-panel">
        {filtered.length ? (
          <>
            <div className="table-header">
              <span>NAME</span>
              <span>LAST OPENED</span>
              <span>SIZE</span>
              <span>ACTIONS</span>
            </div>
            {filtered.map((file) => (
              <FileCard
                key={file.id}
                file={file}
                onOpen={() =>
                  navigate(
                    file.type === 'application/x-opendesk-ocr+json'
                      ? '/ocr/?id=' + encodeURIComponent(file.id)
                      : file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
                        ? documentUrl('pdf', file.id)
                        : documentUrl('file', file.id),
                  )
                }
                onStar={() => void toggleStar(file)}
                onDelete={() => setPending(file)}
              />
            ))}
          </>
        ) : (
          <div className="empty-state">
            <div className="empty-icon">
              {query ? <Search size={26} /> : starredOnly ? <Star size={26} /> : <File size={26} />}
            </div>
            <h3>
              {query
                ? 'No matching files'
                : starredOnly
                  ? 'Nothing starred yet'
                  : 'Your workspace is ready'}
            </h3>
            <p>
              {query
                ? 'Try another search term.'
                : starredOnly
                  ? 'Star a file from All files to see it here.'
                  : 'Open a file or start a text document to see it here.'}
            </p>
            {!starredOnly && !query && (
              <button className="text-button" onClick={() => input.current?.click()}>
                <Plus size={16} /> Add your first file
              </button>
            )}
          </div>
        )}
      </div>
      <div className="bottom-note">
        <ShieldCheck size={15} /> Stored in your browser on this device. Clear browser data and
        these files may be lost.
      </div>
      <input
        ref={input}
        className="sr-only"
        type="file"
        multiple
        aria-label="Choose files to open"
        onChange={onInput}
      />
      {busy && (
        <div className="processing" role="status">
          Saving files locally…
        </div>
      )}
      {dragging && <DropZone />}
      {pending && (
        <ConfirmDialog
          name={pending.name}
          onCancel={() => setPending(undefined)}
          onConfirm={() => void remove(pending)}
        />
      )}
      {deleted && (
        <div className="undo-toast" role="status">
          Deleted “{deleted.name}” <button onClick={() => void undo()}>Undo</button>
        </div>
      )}
    </div>
  );
}
