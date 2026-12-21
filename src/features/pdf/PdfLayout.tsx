import { Pin } from './desk/Visuals';
import Rail from './desk/Rail';
import type { Studio } from './useStudio';
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PageRef } from './operations';
import PdfStatus from './PdfStatus';
import PdfPage from './PdfPage';
export default function PdfLayout({
  pdf,
  studio,
  busy,
  pages,
  selected,
  zoom,
  onZoom,
  matches,
  checkedPages,
  onToggleCheck,
  view,
  onSelect,
  onClickPage,
}: {
  pdf: PDFDocumentProxy;
  studio: Studio;
  busy: boolean;
  pages: PageRef[];
  selected: number;
  zoom: number;
  onZoom: (zoom: number) => void;
  matches: number[];
  checkedPages: Set<number>;
  onToggleCheck: (index: number) => void;
  view: RefObject<HTMLDivElement>;
  onSelect: (index: number) => void;
  onClickPage: (index: number) => void;
}) {
  const r = studio.reader;
  const drag = useRef<{ x: number; y: number; left: number; top: number }>();
  const [height, setHeight] = useState(600);
  const [showPages, setShowPages] = useState(true);
  const thumbnails = useRef<HTMLElement>(null);
  const [pageWidth, setPageWidth] = useState(640);
  const [thumbWidth, setThumbWidth] = useState(92);
  useEffect(() => {
    const viewport = view.current;
    const sidebar = thumbnails.current;
    if (!viewport || !sidebar) return;
    const observer = new ResizeObserver(() => {
      setPageWidth(viewport.clientWidth);
      setHeight(viewport.clientHeight);
      setThumbWidth(sidebar.clientWidth - 18);
    });
    observer.observe(viewport);
    observer.observe(sidebar);
    return () => observer.disconnect();
  }, [view]);
  return (
    <>
      <PdfStatus
        studio={studio}
        count={pages.length}
        selected={selected}
        zoom={zoom}
        onZoom={(z) => {
          r.setFit('');
          onZoom(z);
        }}
        showPages={showPages}
        togglePages={() => setShowPages(!showPages)}
      />
      <div className="pdf-layout">
        <Pin s={studio} />
        <Rail s={studio} toggle={() => setShowPages(!showPages)} />
        <aside
          id="page-thumbnails"
          hidden={!showPages}
          className="pdf-thumbnails"
          aria-label="Page thumbnails"
          ref={thumbnails}
        >
          {pages.map((page, index) => (
            <PdfPage
              key={`thumb-${page.index}-${index}`}
              pdf={pdf}
              pageNumber={page.index + 1}
              displayNumber={index + 1}
              rotation={page.rotation}
              zoom={zoom}
              containerWidth={thumbWidth}
              selected={selected === index}
              onSelect={() => onSelect(index)}
              thumbnail
              checked={checkedPages.has(page.index)}
              onCheck={() => onToggleCheck(page.index)}
              match={matches.includes(page.index)}
            />
          ))}
        </aside>
        <div
          className="pdf-viewport"
          ref={view}
          data-spread={r.spread}
          data-night={r.night}
          data-pan={r.pan}
          onPointerDown={(e) => {
            if (!r.pan || e.button !== 0) return;
            const el = e.currentTarget;
            el.setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (d && r.pan) {
              e.currentTarget.scrollLeft = d.left + d.x - e.clientX;
              e.currentTarget.scrollTop = d.top + d.y - e.clientY;
            }
          }}
          onLostPointerCapture={() => {
            drag.current = undefined;
          }}
        >
          {pages.map((page, index) => (
            <div
              key={`page-${page.index}-${index}`}
              data-position={index}
              hidden={r.present && index !== selected}
              onClick={() => onClickPage(index)}
            >
              <PdfPage
                pdf={pdf}
                studio={studio}
                busy={busy}
                pageNumber={page.index + 1}
                displayNumber={index + 1}
                rotation={page.rotation}
                zoom={zoom}
                containerWidth={r.spread ? pageWidth / 2 - 12 : pageWidth}
                availableHeight={height}
                selected={selected === index}
                onSelect={() => onSelect(index)}
                match={matches.includes(page.index)}
              />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
