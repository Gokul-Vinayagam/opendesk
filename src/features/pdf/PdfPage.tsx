import TextPlane from './desk/TextPlane';
import type { Studio } from './useStudio';
import MarkLayer from './MarkLayer';
import Draw from './Draw';
import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';

export default function PdfPage({
  pdf,
  studio,
  busy,
  pageNumber,
  displayNumber,
  rotation,
  zoom,
  containerWidth,
  availableHeight = 600,
  onSelect,
  selected,
  thumbnail = false,
  match,
  checked = false,
  onCheck,
}: {
  pdf: PDFDocumentProxy;
  studio?: Studio;
  busy?: boolean;
  pageNumber: number;
  displayNumber: number;
  rotation: number;
  zoom: number;
  containerWidth: number;
  availableHeight?: number;
  onSelect: () => void;
  selected: boolean;
  thumbnail?: boolean;
  match?: boolean;
  checked?: boolean;
  onCheck?: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const longPress = useRef<number>();
  useEffect(() => () => window.clearTimeout(longPress.current), []);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  const [renderError, setRenderError] = useState(false);
  const [ratio, setRatio] = useState(1.414);
  const preview =
    studio?.panel === 'Layers' && studio.reader.layers?.pdf === pdf
      ? studio.reader.layers.config
      : undefined;
  const width = thumbnail
    ? Math.max(48, Math.min(92, containerWidth))
    : studio?.reader.fit
      ? Math.min(
          2200,
          Math.max(
            90,
            Math.min(
              containerWidth - 40,
              studio.reader.fit === 'page' ? (availableHeight - 60) / ratio : Infinity,
            ),
          ),
        )
      : Math.min(1280, Math.max(110, Math.min(640, containerWidth - 32) * zoom));
  useEffect(() => {
    const node = root.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setVisible(true);
        else if (!thumbnail) {
          setVisible(false);
          if (canvas.current) {
            canvas.current.width = 0;
            canvas.current.height = 0;
          }
        }
      },
      { rootMargin: thumbnail ? '200px' : '450px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [thumbnail]);
  useEffect(() => {
    if (!visible) return;
    let active = true;
    let task: RenderTask | undefined;
    void Promise.resolve()
      .then(() => pdf.getPage(pageNumber))
      .then(async (page) => {
        if (!active || !canvas.current) return;
        const base = page.getViewport({ scale: 1, rotation: page.rotate + rotation });
        setRatio(base.height / base.width);
        const scale = width / base.width;
        const viewport = page.getViewport({ scale, rotation: page.rotate + rotation });
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        const node = canvas.current;
        node.width = Math.floor(viewport.width * pixelRatio);
        node.height = Math.floor(viewport.height * pixelRatio);
        node.style.width = `${viewport.width}px`;
        node.style.height = `${viewport.height}px`;
        const context = node.getContext('2d');
        if (!context) return;
        task = page.render({
          canvas: node,
          optionalContentConfigPromise: preview,
          canvasContext: context,
          viewport,
          transform: [pixelRatio, 0, 0, pixelRatio, 0, 0],
        });
        try {
          await task.promise;
          if (active) setRenderError(false);
        } catch {
          if (active) setRenderError(true);
        }
      })
      .catch(() => {
        if (active) setRenderError(true);
      });
    return () => {
      active = false;
      task?.cancel();
    };
  }, [pdf, pageNumber, rotation, width, visible, preview]);
  return (
    <div
      ref={root}
      className={`pdf-page ${thumbnail ? 'thumbnail' : ''} ${selected ? 'selected' : ''} ${match ? 'has-match' : ''}`}
      style={{ width, minHeight: width * ratio }}
      data-page={pageNumber}
    >
      {renderError && (
        <p role="alert">This page could not be rendered. Try another copy of the PDF.</p>
      )}
      {thumbnail ? (
        <>
          <label className="pdf-thumbnail-select">
            <span className="sr-only">Select page {displayNumber}</span>
            <input type="checkbox" checked={checked} onChange={onCheck} />
          </label>
          <button
            aria-label={`Go to page ${displayNumber}`}
            onClick={onSelect}
            onTouchStart={() => {
              longPress.current = window.setTimeout(() => {
                onCheck?.();
                longPress.current = undefined;
              }, 550);
            }}
            onTouchEnd={() => window.clearTimeout(longPress.current)}
            onTouchCancel={() => window.clearTimeout(longPress.current)}
          >
            <canvas ref={canvas} aria-hidden="true" />
            <span>{displayNumber}</span>
          </button>
        </>
      ) : (
        <>
          <canvas ref={canvas} aria-label={`Page ${displayNumber}`} role="img" />
          {studio &&
            visible &&
            !renderError &&
            !studio.locked &&
            !studio.sanitizing &&
            !preview && (
              <TextPlane
                pdf={pdf}
                page={pageNumber}
                rotation={rotation}
                width={width}
                highlight={studio.reader.highlight}
              />
            )}
          {studio && visible && !renderError && (!studio.reader.hide || studio.sanitizing) && (
            <MarkLayer studio={studio} page={pageNumber - 1} width={width} busy={!!busy} />
          )}
          {studio?.panel === 'Draw' && visible && !busy && (
            <Draw studio={studio} page={pageNumber - 1} />
          )}
          <span className="page-number">{displayNumber}</span>
        </>
      )}
    </div>
  );
}
