import { useRef } from 'react';
import { FolderOpen, Redo2, Undo2, Share2 } from 'lucide-react';
import type { Studio } from '../useStudio';
import { importFiles } from '../../../lib/storage';
import { useNavigate } from 'react-router-dom';
import { fileRoute } from '../../../lib/fileRoute';
export function FileTools({ s }: { s: Studio }) {
  const picker = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  async function open(f: File) {
    try {
      const [file] = await importFiles([f]);
      navigate(fileRoute(file));
    } catch {
      s.report('Could not open the PDF. Check available local storage.');
    }
  }
  const blocked = s.pageDirty || s.locked || !!s.progress || !!s.values.length;
  return (
    <div className="desk-file">
      <button
        title="Open PDF file"
        aria-label="Open another PDF"
        onClick={() => picker.current?.click()}
      >
        <FolderOpen size={17} />
      </button>
      <input
        ref={picker}
        hidden
        type="file"
        accept=".pdf"
        aria-label="Choose another PDF"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void open(f);
        }}
      />
      <button
        title="Undo annotation"
        aria-label="Undo annotation"
        disabled={blocked || !s.canUndo}
        onClick={() => {
          s.history(true);
          s.show('');
          s.select('');
        }}
      >
        <Undo2 size={17} />
      </button>
      <button
        title="Redo annotation"
        aria-label="Redo annotation"
        disabled={blocked || !s.canRedo}
        onClick={() => {
          s.history(false);
          s.show('');
          s.select('');
        }}
      >
        <Redo2 size={17} />
      </button>
      {navigator.canShare?.({
        files: [new File([s.blob], s.fileName, { type: 'application/pdf' })],
      }) && (
        <button
          title="Share saved PDF"
          aria-label="Share saved PDF"
          disabled={blocked || s.pending}
          onClick={() =>
            void navigator
              .share({ files: [new File([s.blob], s.fileName, { type: 'application/pdf' })] })
              .catch(() => s.report('Sharing closed.'))
          }
        >
          <Share2 size={17} />
        </button>
      )}
    </div>
  );
}
