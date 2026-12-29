import { useWords } from '../lib/locale';
import { fileIntent } from '../app/intent';
import { StudioMark } from './Suite';
import { studios, studioKeys } from './studios';
import { fileRoute } from '../lib/fileRoute';
import { Link } from 'react-router-dom';
import {
  Repeat2,
  FilePenLine,
  ScanText,
  ArrowDownToLine,
  FileText,
  Star,
  Trash2,
} from 'lucide-react';
import { getFile, downloadFile, type FileInfo } from '../lib/storage';
import { dateLabel, editable, fileSize } from '../lib/fileFormat';

export default function FileCard({
  file,
  onOpen,
  onStar,
  onDelete,
}: {
  file: FileInfo;
  onOpen: () => void;
  onStar: () => void;
  onDelete: () => void;
}) {
  const t = useWords();
  const route = fileRoute(file);
  const app = studioKeys.find((key) => route.startsWith('/' + key + '/'));
  const description =
    app === 'ocr'
      ? 'OCR project'
      : app === 'pdf'
        ? 'PDF document'
        : app
          ? studios[app][0]
          : editable(file)
            ? 'Text document'
            : file.type.startsWith('image/')
              ? 'Image'
              : file.type || 'File';
  return (
    <div className="file-row">
      <button className="file-name" {...fileIntent(route)} onClick={onOpen}>
        {app ? (
          <StudioMark app={app} />
        ) : (
          <span className="file-icon">
            <FileText size={21} />
          </span>
        )}
        <span className="file-title">
          <strong title={file.name}>{file.name}</strong>
          <small title={file.type}>{description}</small>
        </span>
      </button>
      <span className="file-date">{dateLabel(file.updatedAt)}</span>
      <span className="file-size">{fileSize(file.size)}</span>
      <div className="file-actions">
        <Link
          className="icon-button"
          title="Convert a copy"
          aria-label={`Convert ${file.name}`}
          to={'/convert/?source=' + encodeURIComponent(file.id)}
        >
          <Repeat2 size={17} />
        </Link>
        {/\.(txt|md|html?|odt|rtf|docx)$/i.test(file.name) && (
          <Link
            className="icon-button"
            title="Edit a copy in Writer"
            aria-label={`Edit ${file.name} in Writer`}
            to={'/writer/?source=' + encodeURIComponent(file.id)}
          >
            <FilePenLine size={17} />
          </Link>
        )}
        {(file.type.startsWith('image/') ||
          file.type === 'application/pdf' ||
          /\.pdf$/i.test(file.name)) && (
          <Link
            className="icon-button"
            title="Recognize text with OCR"
            aria-label={`OCR ${file.name}`}
            to={'/ocr/?source=' + encodeURIComponent(file.id)}
          >
            <ScanText size={17} />
          </Link>
        )}
        <button
          className={`icon-button ${file.starred ? 'is-starred' : ''}`}
          onClick={onStar}
          aria-label={t(file.starred ? 'Unstar' : 'Star') + ' ' + file.name}
          title={t(file.starred ? 'Unstar' : 'Star')}
        >
          <Star size={17} fill={file.starred ? 'currentColor' : 'none'} />
        </button>
        <button
          className="icon-button"
          onClick={async () => {
            const stored = await getFile(file.id);
            if (stored) downloadFile(stored);
          }}
          aria-label={t('Download') + ' ' + file.name}
          title={t('Download')}
        >
          <ArrowDownToLine size={17} />
        </button>
        <button
          className="icon-button"
          onClick={onDelete}
          aria-label={t('Delete') + ' ' + file.name}
          title={t('Delete')}
        >
          <Trash2 size={17} />
        </button>
      </div>
    </div>
  );
}
