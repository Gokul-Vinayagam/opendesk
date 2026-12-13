import {
  ArrowDownToLine,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  FilePlus2,
  LoaderCircle,
  MoreHorizontal,
  RotateCw,
  Scissors,
  Search,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
interface Props {
  name: string;
  count: number;
  selected: number;
  zoom: number;
  busy: boolean;
  disabled: boolean;
  error: string;
  query: string;
  searching: boolean;
  progress: number;
  total: number;
  matches: number;
  onBack: () => void;
  onZoom: (direction: -1 | 1) => void;
  onSave: () => void;
  onMove: (direction: -1 | 1) => void;
  onRotate: () => void;
  onDelete: () => void;
  onMerge: (event: ChangeEvent<HTMLInputElement>) => void;
  onSplit: () => void;
  onDownload: () => void;
  onQuery: (value: string) => void;
  onCancelSearch: () => void;
  onFirstResult: () => void;
  onCancelOperation: () => void;
}
export default function PdfControls(props: Props) {
  const p = { ...props, busy: props.busy || props.disabled };
  const mergeInput = useRef<HTMLInputElement>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const closeAfter = (action: () => void) => {
    action();
    setMoreOpen(false);
  };
  return (
    <>
      <header className="pdf-toolbar">
        <button className="icon-button" aria-label="All files" title="All files" onClick={p.onBack}>
          <ArrowLeft size={19} />
        </button>
        <strong className="pdf-filename">{p.name}</strong>
        <span className="pdf-count">{p.count} pages</span>
        <div className="pdf-zoom">
          <button
            className="icon-button"
            aria-label="Zoom out"
            title="Zoom out"
            onClick={() => p.onZoom(-1)}
          >
            <ZoomOut size={18} />
          </button>
          <span>{Math.round(p.zoom * 100)}%</span>
          <button
            className="icon-button"
            aria-label="Zoom in"
            title="Zoom in"
            onClick={() => p.onZoom(1)}
          >
            <ZoomIn size={18} />
          </button>
        </div>
        <button className="primary-button compact" onClick={p.onSave} disabled={p.busy}>
          Save copy
        </button>
      </header>
      <div className="pdf-tools">
        <button onClick={() => p.onMove(-1)} disabled={p.selected === 0 || p.busy}>
          <ChevronLeft size={17} /> Move left
        </button>
        <button onClick={() => p.onMove(1)} disabled={p.selected >= p.count - 1 || p.busy}>
          Move right <ChevronRight size={17} />
        </button>
        <button onClick={p.onRotate} disabled={p.busy}>
          <RotateCw size={17} /> Rotate
        </button>
        <button onClick={p.onDelete} disabled={p.count <= 1 || p.busy}>
          <Trash2 size={17} /> Delete page
        </button>
        <button onClick={() => mergeInput.current?.click()} disabled={p.busy}>
          <FilePlus2 size={17} /> Merge PDF
        </button>
        <button onClick={p.onSplit} disabled={p.busy}>
          <Scissors size={17} /> Split after page {p.selected + 1}
        </button>
        <button onClick={p.onDownload} disabled={p.busy}>
          <ArrowDownToLine size={17} /> Download PDF
        </button>
        <input
          ref={mergeInput}
          type="file"
          multiple
          accept="application/pdf,.pdf"
          aria-label="Choose PDF to merge"
          className="sr-only"
          onChange={p.onMerge}
        />
      </div>
      <div className="pdf-search">
        <Search size={17} />
        <label className="sr-only" htmlFor="pdf-search">
          Search PDF text
        </label>
        <input
          id="pdf-search"
          placeholder="Search this PDF"
          value={p.query}
          onChange={(event) => p.onQuery(event.target.value)}
        />
        {p.query && (
          <span role="status">
            {p.searching ? `Searching ${p.progress}/${p.total}` : `${p.matches} pages found`}
          </span>
        )}
        {p.searching && (
          <button
            className="icon-button"
            title="Cancel search"
            aria-label="Cancel search"
            onClick={p.onCancelSearch}
          >
            <X size={16} />
          </button>
        )}
        {p.matches > 0 && (
          <button className="pdf-result" onClick={p.onFirstResult}>
            First result
          </button>
        )}
      </div>
      {props.busy && (
        <div className="pdf-progress" role="status">
          <LoaderCircle size={17} /> Processing PDF… <progress aria-label="Processing PDF" />
          <button onClick={p.onCancelOperation}>Cancel</button>
        </div>
      )}
      {p.error && (
        <div className="pdf-error" role="alert">
          {p.error}
        </div>
      )}
      <nav className="pdf-mobile-actions" aria-label="PDF actions">
        <button onClick={() => p.onZoom(-1)} aria-label="Mobile zoom out" title="Zoom out">
          <ZoomOut size={19} />
          <span>Smaller</span>
        </button>
        <button onClick={() => p.onZoom(1)} aria-label="Mobile zoom in" title="Zoom in">
          <ZoomIn size={19} />
          <span>Larger</span>
        </button>
        <button onClick={p.onRotate} disabled={p.busy} aria-label="Mobile rotate" title="Rotate">
          <RotateCw size={19} />
          <span>Rotate</span>
        </button>
        <button
          onClick={p.onDownload}
          disabled={p.busy}
          aria-label="Mobile download"
          title="Download"
        >
          <ArrowDownToLine size={19} />
          <span>Download</span>
        </button>
        <button onClick={() => setMoreOpen(true)} aria-label="More PDF actions" title="More">
          <MoreHorizontal size={19} />
          <span>More</span>
        </button>
      </nav>
      {moreOpen && (
        <div className="pdf-more-backdrop" onClick={() => setMoreOpen(false)}>
          <div
            className="pdf-more-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="More PDF actions"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="pdf-more-heading">
              <strong>Page actions</strong>
              <button aria-label="Close PDF actions" onClick={() => setMoreOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <button
              onClick={() => closeAfter(() => p.onMove(-1))}
              disabled={p.selected === 0 || p.busy}
            >
              Move left
            </button>
            <button
              onClick={() => closeAfter(() => p.onMove(1))}
              disabled={p.selected >= p.count - 1 || p.busy}
            >
              Move right
            </button>
            <button onClick={() => closeAfter(p.onDelete)} disabled={p.count <= 1 || p.busy}>
              Delete page
            </button>
            <button
              onClick={() => {
                mergeInput.current?.click();
                setMoreOpen(false);
              }}
              disabled={p.busy}
            >
              Merge PDF
            </button>
            <button onClick={() => closeAfter(p.onSplit)} disabled={p.busy}>
              Split after page {p.selected + 1}
            </button>
            <button onClick={() => closeAfter(p.onSave)} disabled={p.busy}>
              Save copy
            </button>
          </div>
        </div>
      )}
    </>
  );
}
