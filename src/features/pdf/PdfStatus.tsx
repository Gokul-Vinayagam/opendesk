import { Stepper, ViewKeys } from './desk/ViewKeys';
import type { Studio } from './useStudio';
import { PanelLeft, ZoomIn, ZoomOut } from 'lucide-react';
export default function PdfStatus(p: {
  selected: number;
  studio: Studio;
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
      <Stepper s={p.studio} />
      <span className="pdf-count">
        Page {p.selected + 1} ·{' '}
        <span>
          {p.count} {p.count === 1 ? 'page' : 'pages'}
        </span>
      </span>
      <ViewKeys s={p.studio} />
      <div className="pdf-zoom">
        <input
          aria-label="Zoom level"
          type="range"
          value={Math.round(p.zoom * 100)}
          min={50}
          max={200}
          step={5}
          onChange={(e) => p.onZoom(Number(e.target.value) / 100)}
        />
        <button
          className="icon-button"
          aria-label="Zoom out"
          title="Zoom out"
          disabled={p.zoom <= 0.5}
          onClick={() => p.onZoom(Math.max(0.5, p.zoom - 0.25))}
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
          onClick={() => p.onZoom(Math.min(2, p.zoom + 0.25))}
        >
          <ZoomIn size={18} />
        </button>
      </div>
    </div>
  );
}
