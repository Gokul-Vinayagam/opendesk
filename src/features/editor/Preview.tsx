import MediaPreview from './MediaPreview';
import { File } from 'lucide-react';
import type { StoredFile } from '../../lib/storage';
import { fileSize } from '../../lib/fileFormat';
export default function Preview({ file }: { file: StoredFile }) {
  return (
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
  );
}
