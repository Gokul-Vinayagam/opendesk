import { useEffect, useState, type ReactNode, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
export default function Overflow({
  children,
  tab,
  selector = '#writer-tools',
}: {
  children: ReactNode;
  tab: string;
  selector?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [edges, set] = useState({ left: false, right: false });
  useEffect(() => {
    const bar = host.current?.querySelector<HTMLElement>(selector);
    if (!bar) return;
    const update = () => {
      const left = bar.scrollLeft > 2,
        right = bar.scrollWidth - bar.scrollLeft - bar.clientWidth > 2;
      set((old) => (old.left === left && old.right === right ? old : { left, right }));
    };
    const observer = new ResizeObserver(update);
    observer.observe(bar);
    for (const child of bar.children) observer.observe(child);
    bar.addEventListener('scroll', update);
    return () => {
      observer.disconnect();
      bar.removeEventListener('scroll', update);
    };
  }, [tab, selector]);
  function scroll(dir: number) {
    const bar = host.current?.querySelector<HTMLElement>(selector);
    if (bar)
      bar.scrollBy({
        left: dir * bar.clientWidth * 0.72,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      });
  }
  return (
    <div ref={host} className={'wd-rail' + (edges.left || edges.right ? ' has-scroll' : '')}>
      {children}
      {edges.left && (
        <button
          className="wd-back"
          onClick={() => scroll(-1)}
          title="Previous tools"
          aria-label="Previous tools"
        >
          <ChevronLeft size={16} />
        </button>
      )}
      {edges.right && (
        <button
          className="wd-next"
          onClick={() => scroll(1)}
          title="More tools"
          aria-label="More tools"
        >
          <ChevronRight size={16} />
        </button>
      )}
    </div>
  );
}
