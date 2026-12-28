import { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PageRef } from './operations';
export function usePdfPages(pdf: PDFDocumentProxy | undefined, onDirty: () => void) {
  const [pages, setPages] = useState<PageRef[]>([]);
  const [selected, setSelected] = useState(0);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const view = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!pdf) return;
    queueMicrotask(() => {
      setPages(Array.from({ length: pdf.numPages }, (_, index) => ({ index, rotation: 0 })));
      setSelected(0);
      setChecked(new Set());
    });
  }, [pdf]);
  const selectPage = useCallback((index: number) => {
    setSelected(index);
    view.current
      ?.querySelector(`[data-position="${index}"]`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);
  const toggleCheck = (index: number) =>
    setChecked((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  const move = (direction: -1 | 1) => {
    const target = selected + direction;
    if (target < 0 || target >= pages.length) return;
    setPages((current) => {
      const next = [...current];
      [next[selected], next[target]] = [next[target], next[selected]];
      return next;
    });
    setSelected(target);
    onDirty();
  };
  const rotate = () => {
    setPages((current) =>
      current.map((page, index) =>
        index === selected ? { ...page, rotation: (page.rotation + 90) % 360 } : page,
      ),
    );
    onDirty();
  };
  const remove = () => {
    if (pages.length <= 1) return;
    const removed = pages[selected].index;
    setPages((current) => current.filter((_, index) => index !== selected));
    setChecked((current) => {
      const next = new Set(current);
      next.delete(removed);
      return next;
    });
    setSelected((current) => Math.max(0, current - 1));
    onDirty();
  };
  return {
    pages,
    selected,
    checked,
    view,
    setSelected,
    selectPage,
    toggleCheck,
    move,
    rotate,
    remove,
  };
}
