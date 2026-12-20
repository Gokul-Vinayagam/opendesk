import { useEffect, useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FileText, FolderOpen } from 'lucide-react';
import { importFiles, listFiles, type StoredFile } from '../../lib/storage';
import { fileRoute } from '../../lib/fileRoute';
import { StudioTitle, DropTarget } from '../../components/Suite';
const isPdf = (file: Pick<File, 'name' | 'type'>) =>
  file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
export default function PdfLibrary() {
  const [files, setFiles] = useState<StoredFile[]>([]),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  useEffect(() => {
    void listFiles()
      .then((items) => setFiles(items.filter(isPdf)))
      .catch(() => setError('Cannot load local PDFs.'));
  }, []);
  async function open(selected: File[]) {
    if (busy || !selected.length) return;
    if (selected.length !== 1 || !isPdf(selected[0])) {
      setError('Choose one PDF. You can merge more files in the editor.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const [file] = await importFiles(selected);
      if (picker.current) navigate(fileRoute(file));
    } catch {
      setError('Could not save a local copy. Check available storage and try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="content suite-page pdf-library"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void open(Array.from(e.dataTransfer.files));
      }}
    >
      <div className="suite-head">
        <StudioTitle app="pdf">Organize pages, annotate and sign a local copy.</StudioTitle>
        <button className="primary-button" disabled={busy} onClick={() => picker.current?.click()}>
          <FolderOpen size={18} /> Open PDF
        </button>
      </div>
      <input
        ref={picker}
        type="file"
        hidden
        accept=".pdf,application/pdf"
        aria-label="Import PDF"
        onChange={(e) => {
          void open(Array.from(e.target.files ?? []));
          e.target.value = '';
        }}
      />
      <DropTarget title="Drop a PDF here" disabled={busy} onClick={() => picker.current?.click()}>
        or choose one from your device
      </DropTarget>
      {error && <p role="alert">{error}</p>}
      {busy && <p role="status">Saving local copy…</p>}
      <h2>Recent PDFs</h2>
      {files.length ? (
        files.map((file) => (
          <Link key={file.id} to={fileRoute(file)}>
            <FileText size={18} />
            <strong>{file.name}</strong>
            <small>{new Date(file.updatedAt).toLocaleDateString()}</small>
          </Link>
        ))
      ) : (
        <p>PDFs you open on this device will appear here.</p>
      )}
    </section>
  );
}
