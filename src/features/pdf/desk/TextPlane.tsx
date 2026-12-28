import { useEffect, useRef, useState } from 'react';
import { TextLayer, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
type Props = {
  pdf: PDFDocumentProxy;
  page: number;
  rotation: number;
  width: number;
  highlight: boolean;
};
type Box = { name: string; rect: number[] };
export default function TextPlane({ pdf, page, rotation, width, highlight }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const [boxes, setBoxes] = useState<Box[]>([]);
  useEffect(() => {
    const host = el.current!;
    let active = true,
      layer: TextLayer | undefined;
    void pdf
      .getPage(page)
      .then(async (p) => {
        if (!active) return;
        const angle = p.rotate + rotation;
        const scale = width / p.getViewport({ scale: 1, rotation: angle }).width;
        const viewport = p.getViewport({ scale, rotation: angle });
        host.style.setProperty('--total-scale-factor', String(scale * p.userUnit));
        const content = await p.getTextContent();
        if (!active) return;
        layer = new TextLayer({ textContentSource: content, container: host, viewport });
        await layer.render();
        if (highlight && active) {
          const annotations: unknown[] = await p.getAnnotations();
          if (active)
            setBoxes(
              annotations.flatMap((a) => {
                if (
                  !a ||
                  typeof a !== 'object' ||
                  !('fieldName' in a) ||
                  !('rect' in a) ||
                  !Array.isArray(a.rect)
                )
                  return [];
                return [
                  {
                    name: String(a.fieldName),
                    rect: [
                      ...viewport.convertToViewportPoint(a.rect[0], a.rect[1]),
                      ...viewport.convertToViewportPoint(a.rect[2], a.rect[3]),
                    ].map(Number),
                  },
                ];
              }),
            );
        }
      })
      .catch(() => {
        if (active) host.replaceChildren();
      });
    return () => {
      active = false;
      layer?.cancel();
      host.replaceChildren();
    };
  }, [pdf, page, rotation, width, highlight]);
  return (
    <>
      <div ref={el} className="desk-text" aria-hidden="true" />
      {highlight &&
        boxes.map(({ name, rect: [x, y, u, v] }, i) => (
          <span
            key={i}
            title={name}
            className="desk-field"
            style={{
              left: Math.min(x, u),
              top: Math.min(y, v),
              width: Math.abs(x - u),
              height: Math.abs(y - v),
            }}
          />
        ))}
    </>
  );
}
