import { PanelLeft, ZoomIn, ZoomOut } from 'lucide-react';
export default function PdfStatus(p: {
  selected: number;
  count: number;
  zoom: number;
  onZoom: (zoom: number) => void;
  showPages: boolean;
  togglePages: () => void;
}) {
  return (
    <div className="pdf-foot">
      <button
        className="icon-button"
        title="Page thumbnails"
        aria-label="Page thumbnails"
        aria-expanded={p.showPages}
        aria-controls="page-thumbnails"
        onClick={p.togglePages}
      >
        <PanelLeft size={17} />
      </button>
      <span className="pdf-count">
        Page {p.selected + 1} ·{' '}
        <span>
          {p.count} {p.count === 1 ? 'page' : 'pages'}
        </span>
      </span>
      <div className="pdf-zoom">
        <button
          className="icon-button"
          aria-label="Zoom out"
          title="Zoom out"
          disabled={p.zoom <= 0.5}
          onClick={() => p.onZoom(p.zoom - 0.25)}
        >
          <ZoomOut size={18} />
        </button>
        <button
          className="pdf-actual"
          aria-label="Reset zoom"
          title="Reset zoom"
          onClick={() => p.onZoom(1)}
        >
          {Math.round(p.zoom * 100)}%
        </button>
        <button
          className="icon-button"
          aria-label="Zoom in"
          title="Zoom in"
          disabled={p.zoom >= 2}
          onClick={() => p.onZoom(p.zoom + 0.25)}
        >
          <ZoomIn size={18} />
        </button>
      </div>
    </div>
  );
}
