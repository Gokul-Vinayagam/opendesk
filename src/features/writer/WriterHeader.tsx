import { Status } from './desk/Views';
import { Link, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  Download,
  FileText,
  FileCode2,
  FileType2,
  FileDown,
  FolderOpen,
  Plus,
  CheckCheck,
  LoaderCircle,
  FilePenLine,
} from 'lucide-react';
import AppearanceButton from '../../components/AppearanceButton';
import WriterMenu from './WriterMenu';
import type { FileInfo } from '../../lib/storage';
import { newWriter, type WriterDocument } from './model';
import type { useWriterExports } from './useWriterExports';
const formats = [
  ['docx', 'Word document', FileType2],
  ['pdf', 'PDF document', FileDown],
  ['html', 'Web page', FileCode2],
  ['odt', 'OpenDocument (basic layout)', FileType2],
  ['md', 'Markdown', FileCode2],
  ['rtf', 'RTF (basic formatting)', FileText],
  ['txt', 'Plain text', FileText],
] as const;
export default function WriterHeader({
  live,
  doc,
  rename,
  status,
  recent,
  actions,
}: {
  live: React.ReactNode;
  doc: WriterDocument;
  rename: (name: string) => void;
  status: string;
  recent: FileInfo[];
  actions: ReturnType<typeof useWriterExports>;
}) {
  const navigate = useNavigate();
  return (
    <header className="w-titlebar">
      <Link to="/" className="w-brand" aria-label="All files" title="All files">
        <span>
          <FilePenLine size={19} />
        </span>
        <b>
          OpenDesk <em>Writer</em>
        </b>
      </Link>
      <div className="w-document">
        <FileText size={17} aria-hidden />
        <input
          value={doc.name}
          aria-label="Document name"
          title="Rename document"
          maxLength={100}
          onChange={(e) => rename(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
          onBlur={() => {
            if (!doc.name.trim()) rename('Untitled document');
          }}
        />
        <WriterMenu kind="w-recents" title="Recent documents" icon={<ChevronDown size={16} />}>
          <Link to="/writer/">
            <FolderOpen size={17} />
            New / Open
          </Link>
          <strong>Recent documents</strong>
          {recent.map((f) => (
            <Link
              key={f.id}
              aria-current={doc.id === f.id ? 'page' : undefined}
              to={'/writer/?id=' + f.id}
            >
              <FileText size={17} />
              <span>{f.id === doc.id ? doc.name : f.name.replace(/\.opendoc$/, '')}</span>
            </Link>
          ))}
        </WriterMenu>
      </div>
      <button
        className="w-command w-new"
        title="New blank document"
        aria-label="New blank document"
        disabled={status !== 'Saved' || !!actions.busy}
        onClick={() =>
          void newWriter()
            .then((d) => navigate('/writer/?id=' + d.id))
            .catch(() => actions.setError('Could not create a document. Check local storage.'))
        }
      >
        <Plus size={18} />
      </button>
      <span
        className="writer-save"
        aria-label={status}
        role="status"
        title={status === 'Saved' ? 'Saved on this device' : status}
      >
        {status === 'Saved' ? <CheckCheck size={17} /> : <LoaderCircle size={16} />}
        <span>{status}</span>
      </span>
      {live}
      <Status />
      <AppearanceButton />
      <WriterMenu
        title="Export"
        kind="w-export"
        icon={
          <>
            <Download size={16} />
            <span>Export</span>
            <ChevronDown size={14} />
          </>
        }
      >
        <strong>Export a copy</strong>
        {formats.map(([format, label, Icon]) => (
          <button
            key={format}
            disabled={!!actions.busy}
            aria-label={format.toUpperCase()}
            onClick={() => void actions.run(format)}
          >
            <Icon size={18} />
            {label}
            <small>.{format}</small>
          </button>
        ))}
      </WriterMenu>
    </header>
  );
}
