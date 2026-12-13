import { useRef, useState, type PointerEvent } from 'react';
import { clamp, type Point } from './studioTypes';
import type { Studio } from './useStudio';
export default function Draw({ studio, page }: { studio: Studio; page: number }) {
  const path = useRef<Point[]>([]);
  const [stroke, preview] = useState('');
  function point(e: PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    return {
      x: clamp((e.clientX - box.left) / box.width),
      y: clamp((e.clientY - box.top) / box.height),
    };
  }
  return (
    <svg
      aria-label="Draw on page"
      className="ink-layer"
      viewBox="0 0 1 1"
      preserveAspectRatio="none"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        path.current = [point(e)];
      }}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const p = point(e);
        path.current.push(p);
        preview((prev) => prev + ' ' + p.x + ',' + p.y);
      }}
      onPointerCancel={() => {
        path.current = [];
        preview('');
      }}
      onPointerUp={(e) => {
        const pts = path.current;
        preview('');
        path.current = [];
        if (pts.length < 2) return;
        pts.push(point(e));
        const start = pts.reduce((a, p) => ({ x: Math.min(a.x, p.x), y: Math.min(a.y, p.y) }), {
          x: 0.98,
          y: 0.98,
        });
        const size = pts.reduce(
          (a, p) => ({
            width: Math.max(a.width, p.x - start.x),
            height: Math.max(a.height, p.y - start.y),
          }),
          { width: 0.02, height: 0.02 },
        );
        studio.add('ink', page, {
          ...start,
          ...size,
          points: pts.map((p) => ({
            x: (p.x - start.x) / size.width,
            y: (p.y - start.y) / size.height,
          })),
        });
      }}
    >
      <polyline
        points={stroke}
        stroke="#243f35"
        fill="none"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
