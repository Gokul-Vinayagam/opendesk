import MediaPreview from './MediaPreview';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowDownToLine, ArrowLeft, Check, Clock3, File } from 'lucide-react';
import { downloadFile, putFile, type StoredFile } from '../../lib/storage';
import { editable, fileSize } from '../../lib/fileFormat';

interface Draft {
  name: string;
  text: string;
  revision: number;
}
const journalKey = (id: string) => `opendesk-draft-${id}`;
export default function Document({ initialFile }: { initialFile: StoredFile }) {
  const id = initialFile.id;
  const navigate = useNavigate();
  const [file, setFile] = useState<StoredFile>();
  const [draft, setDraft] = useState<Draft>({ name: '', text: '', revision: 0 });
  const [status, setStatus] = useState('Loading…');
  const currentFile = useRef<StoredFile>();
  const currentDraft = useRef<Draft>(draft);
  const persistedRevision = useRef(0);
  const writeQueue = useRef<Promise<StoredFile | undefined>>(Promise.resolve(undefined));
  const mounted = useRef(true);
  const flush = useCallback((): Promise<StoredFile | undefined> => {
    const source = currentFile.current;
    const snapshot = currentDraft.current;
    if (!source || !editable(source) || snapshot.revision <= persistedRevision.current)
      return writeQueue.current;
    const blob = new Blob([snapshot.text], { type: source.type });
    const next: StoredFile = {
      ...source,
      name: snapshot.name.trim() || source.name,
      blob,
      size: blob.size,
      updatedAt: Date.now(),
    };
    const write = writeQueue.current
      .catch(() => undefined)
      .then(async () => {
        await putFile(next);
        currentFile.current = next;
        persistedRevision.current = Math.max(persistedRevision.current, snapshot.revision);
        if (currentDraft.current.revision === snapshot.revision) {
          try {
            localStorage.removeItem(journalKey(next.id));
          } catch {
            /* Storage may be unavailable. */
          }
          if (mounted.current) {
            setFile(next);
            setStatus('Saved on this device');
          }
        }
        return next;
      });
    writeQueue.current = write;
    return write;
  }, []);
  useEffect(() => {
    mounted.current = true;
    let active = true;
    const result = initialFile;
    void (async () => {
      const initial = {
        name: result.name,
        text: editable(result) ? await result.blob.text() : '',
        revision: 0,
      };
      try {
        const saved = localStorage.getItem(journalKey(id));
        if (saved) {
          const recovered = JSON.parse(saved) as Draft;
          if (typeof recovered.name === 'string' && typeof recovered.text === 'string') {
            initial.name = recovered.name;
            initial.text = recovered.text;
            initial.revision = 1;
          }
        }
      } catch {
        /* A malformed draft does not hide the stored file. */
      }
      if (!active) return;
      currentFile.current = result;
      setFile(result);
      currentDraft.current = initial;
      setDraft(initial);
      setStatus(initial.revision ? 'Saving…' : 'Saved on this device');
      if (initial.revision) void flush();
    })();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') void flush();
    };
    const onPageHide = () => {
      void flush();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      active = false;
      mounted.current = false;
      void flush();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [id, initialFile, flush]);
  useEffect(() => {
    if (draft.revision <= persistedRevision.current) return;
    const timer = window.setTimeout(() => {
      void flush();
    }, 600);
    return () => window.clearTimeout(timer);
  }, [draft, flush]);
  const edit = (part: Partial<Pick<Draft, 'name' | 'text'>>) => {
    const next = { ...currentDraft.current, ...part, revision: currentDraft.current.revision + 1 };
    currentDraft.current = next;
    setDraft(next);
    setStatus('Saving…');
    if (id) {
      try {
        localStorage.setItem(journalKey(id), JSON.stringify(next));
      } catch {
        /* IndexedDB save still runs. */
      }
    }
  };
  if (!file)
    return (
      <div className="content" role="status">
        Loading document…
      </div>
    );
  return (
    <div className="content document-page">
      <div className="document-bar">
        <button
          className="back-link"
          onClick={() => {
            void flush().then(() => navigate('/'));
          }}
        >
          <ArrowLeft size={18} /> All files
        </button>
        <div className="document-actions">
          {editable(file) && (
            <span className="save-state" role="status">
              <Check size={15} /> {status}
            </span>
          )}
          <button
            className="primary-button compact"
            onClick={() => {
              void flush().then((saved) => downloadFile(saved ?? file));
            }}
          >
            <ArrowDownToLine size={17} /> Download
          </button>
        </div>
      </div>
      {editable(file) ? (
        <div className="editor-card">
          <label htmlFor="document-name" className="sr-only">
            Document name
          </label>
          <input
            id="document-name"
            className="document-name"
            value={draft.name}
            onChange={(event) => edit({ name: event.target.value })}
            onBlur={() => {
              void flush();
            }}
          />
          <div className="editor-meta">
            <Clock3 size={15} /> Plain text ·{' '}
            {draft.text.trim() ? draft.text.trim().split(/\s+/).length : 0} words
          </div>
          <label htmlFor="document-content" className="sr-only">
            Document content
          </label>
          <textarea
            id="document-content"
            className="document-content"
            value={draft.text}
            onChange={(event) => edit({ text: event.target.value })}
            onBlur={() => {
              void flush();
            }}
            placeholder="Every great idea starts somewhere…"
          />
        </div>
      ) : (
        <div className="preview-card">
          {['image/gif', 'video/mp4'].includes(file.type) ? (
            <MediaPreview key={file.id} file={file} />
          ) : (
            <>
              <div className="empty-icon">
                <File size={28} />
              </div>
              <h2>{file.name}</h2>
              <p>This file is safely stored here. Download it to open in a compatible app.</p>
            </>
          )}
          <div className="preview-details">
            {file.type} · {fileSize(file.size)}
          </div>
        </div>
      )}
    </div>
  );
}
