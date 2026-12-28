import { useWords } from '../../lib/locale';
import WorkbenchLink from './WorkbenchLink';
import { trash, restore, type Snapshot } from '../../lib/recovery';
import { WorkspaceHeading } from '../../components/WorkspaceHeading';
import FindInside from './FindInside';
import OpenEditor from './OpenEditor';
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { fileRoute } from '../../lib/fileRoute';
import { File, FilePlus2, FolderOpen, Plus, Search, ShieldCheck, Star } from 'lucide-react';
import {
  createTextFile,
  importFiles,
  listCards,
  putFile,
  toggleStar as star,
  type FileInfo,
} from '../../lib/storage';
import { Launchers } from '../../components/Suite';
import FileCard from '../../components/FileCard';
import DropZone from '../../components/DropZone';
import ConfirmDialog from '../../components/ConfirmDialog';
export default function Home({ starredOnly = false }: { starredOnly?: boolean }) {
  const t = useWords();
  const [files, setFiles] = useState<FileInfo[]>([]);
  const [order, sort] = useState('Recent');
  const [query, setQuery] = useState('');
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<FileInfo>();
  const [deleted, setDeleted] = useState<Snapshot>();
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const searchInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (new URLSearchParams(location.search).has('search')) searchInput.current?.focus();
  }, [location]);
  const refresh = async () => setFiles(await listCards());
  useEffect(() => {
    void listCards().then(setFiles);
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
    navigate(fileRoute(file));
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
  if (order === 'Name')
    filtered.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  if (order === 'Largest') filtered.sort((a, b) => b.size - a.size);
  if (order === 'Oldest') filtered.reverse();
  const toggleStar = async (file: FileInfo) => {
    await star(file.id);
    await refresh();
  };
  useEffect(() => {
    if (!deleted) return;
    const timer = window.setTimeout(() => setDeleted(undefined), 5000);
    return () => window.clearTimeout(timer);
  }, [deleted]);
  const remove = async (file: FileInfo) => {
    setPending(undefined);
    try {
      setDeleted(await trash(file.id));
    } catch {
      window.alert('Could not move this file to Recovery. Check storage space.');
    }
    await refresh();
  };
  const undo = async () => {
    if (!deleted) return;
    try {
      await restore(deleted.key);
    } catch {
      window.alert('Could not undo. Check Workbench → Recovery.');
    }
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
      <div className="welcome-head">
        <WorkspaceHeading starred={starredOnly} />
        <div className="home-actions">
          {!starredOnly && (
            <button className="secondary-button" onClick={() => void create()}>
              <FilePlus2 size={17} /> {t('New text document')}
            </button>
          )}
          <button className="secondary-button" onClick={() => input.current?.click()}>
            <FolderOpen size={18} /> {t('Open files')}
          </button>
          {!starredOnly && <OpenEditor refresh={refresh} />}
        </div>
      </div>
      {!starredOnly && <Launchers />}
      <div className="library-controls">
        <WorkbenchLink />
        <div className="section-heading">
          <div>
            <h2>
              {t(starredOnly ? 'Starred' : 'Recent files')}{' '}
              <span className="count">{filtered.length}</span>
            </h2>
          </div>
          <label className="search-box">
            <Search size={17} />
            <span className="sr-only">{t('Search files')}</span>
            <input
              ref={searchInput}
              id="file-search"
              placeholder={t('Search files') + '...'}
              type="search"
              aria-keyshortcuts="Control+k Meta+k"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            {!query && (
              <kbd aria-hidden>{navigator.platform.includes('Mac') ? '⌘ K' : 'Ctrl K'}</kbd>
            )}
          </label>
          <select aria-label={t('Sort files')} value={order} onChange={(e) => sort(e.target.value)}>
            {(['Recent', 'Oldest', 'Name', 'Largest'] as const).map((k) => (
              <option key={k} value={k}>
                {t(k)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <FindInside query={query} />
      <div className="file-panel">
        {filtered.length ? (
          <>
            <div className="table-header">
              <span>{t('NAME')}</span>
              <span>{t('UPDATED')}</span>
              <span>{t('SIZE')}</span>
              <span>{t('ACTIONS')}</span>
            </div>
            {filtered.map((file) => (
              <FileCard
                key={file.id}
                file={file}
                onOpen={() => navigate(fileRoute(file))}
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
                ? t('No matching files')
                : starredOnly
                  ? t('Nothing starred yet')
                  : t('Your workspace is ready')}
            </h3>
            <p>
              {query
                ? t('Try another search term.')
                : starredOnly
                  ? t('Star a file from All files to see it here.')
                  : 'Drop files here or choose an app above to get started.'}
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
          {t('Saving files locally…')}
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
          {t('Deleted')} “{deleted.name}” <button onClick={() => void undo()}>{t('Undo')}</button>
        </div>
      )}
    </div>
  );
}
