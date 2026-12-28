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
      setThumbWidth(sidebar.clientWidth - 18);
    });
    observer.observe(viewport);
    observer.observe(sidebar);
    return () => observer.disconnect();
  }, [view]);
  return (
    <>
      <PdfStatus
        count={pages.length}
        selected={selected}
        zoom={zoom}
        onZoom={onZoom}
        showPages={showPages}
        togglePages={() => setShowPages(!showPages)}
      />
      <div className="pdf-layout">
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
        <div className="pdf-viewport" ref={view}>
          {pages.map((page, index) => (
            <div
              key={`page-${page.index}-${index}`}
              data-position={index}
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
                containerWidth={pageWidth}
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
