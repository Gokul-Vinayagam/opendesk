import { Minus, Plus, Scan, Maximize2, Minimize2, PanelLeft, FileText } from 'lucide-react';
import Tool from './Tool';
export default function WriterCounts({
  text,
  paragraphs,
  pages,
  zoom,
  setZoom,
  focus,
  setFocus,
  outline,
  toggleOutline,
}: {
  text: string;
  paragraphs: number;
  pages: number;
  zoom: number;
  setZoom: (n: number) => void;
  focus: boolean;
  setFocus: (v: boolean) => void;
  outline: boolean;
  toggleOutline: () => void;
}) {
  const words = text.trim() ? text.trim().split(/\s+/u).length : 0;
  return (
    <footer className="writer-counts">
      <Tool icon={PanelLeft} label="Document outline" active={outline} press={toggleOutline} />
      <span title="Estimated pages. Print preview shows final page breaks.">
        ~{pages} {pages === 1 ? 'page' : 'pages'}
      </span>
      <span>
        {words} {words === 1 ? 'word' : 'words'}
      </span>
      <span className="w-detail">{text.length} characters</span>
      <span className="w-detail">{paragraphs} paragraphs</span>
      <div className="w-views">
        <Tool
          icon={FileText}
          label="Actual size"
          active={zoom === 100}
          press={() => setZoom(100)}
        />
        <Tool
          icon={Scan}
          label="Fit width"
          press={() => {
            const paper = document.querySelector<HTMLElement>('.w-sheet');
            if (paper?.parentElement)
              setZoom(
                Math.min(
                  200,
                  Math.max(
                    50,
                    Math.floor(
                      ((paper.parentElement.clientWidth - 40) * 100) /
                        ((parseFloat(paper.style.width) * 96) / 25.4),
                    ),
                  ),
                ),
              );
          }}
        />
      </div>
      <div className="w-zoom">
        <Tool
          icon={Minus}
          label="Zoom out"
          disabled={zoom <= 50}
          press={() => setZoom(Math.max(50, zoom - 10))}
        />
        <input
          type="range"
          aria-label="Document zoom"
          min={50}
          max={200}
          value={zoom}
          onChange={(v) => setZoom(Number(v.target.value))}
        />
        <Tool
          icon={Plus}
          label="Zoom in"
          disabled={zoom >= 200}
          press={() => setZoom(Math.min(200, zoom + 10))}
        />
        <button title="Reset zoom" aria-label="Reset zoom" onClick={() => setZoom(100)}>
          {zoom}%
        </button>
      </div>
      <Tool
        icon={focus ? Minimize2 : Maximize2}
        label={focus ? 'Exit focus mode' : 'Focus mode'}
        shortcut="Esc to exit"
        active={focus}
        press={() => setFocus(!focus)}
      />
    </footer>
  );
}
