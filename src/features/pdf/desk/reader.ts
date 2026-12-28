import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useEffect, useState, type RefObject } from 'react';
import type { PageRef } from '../operations';
export type Navigation = {
  view: RefObject<HTMLDivElement>;
  pages: PageRef[];
  selected: number;
  selectPage: (i: number) => void;
  checked: Set<number>;
};
export function useReader(nav: Navigation) {
  const [layers, setLayers] = useState<{
    pdf: PDFDocumentProxy;
    config: ReturnType<PDFDocumentProxy['getOptionalContentConfig']>;
  }>();
  const [pin, setPin] = useState('');
  const [fieldType, setFieldType] = useState('Text');
  const [tab, setTab] = useState('Home'),
    [pan, setPan] = useState(false),
    [night, setNight] = useState(false),
    [spread, setSpread] = useState(false),
    [hide, hideMarks] = useState(false),
    [fit, setFit] = useState(''),
    [speed, setSpeed] = useState(0),
    [highlight, highlightFields] = useState(false),
    [present, presentation] = useState(false);
  const { view, selectPage, selected, pages } = nav;
  const page = pages[selected]?.index ?? 0;
  useEffect(() => {
    if (!speed) return;
    const id = window.setInterval(() => {
      const el = view.current;
      if (!el) return;
      el.scrollTop += speed;
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 1) setSpeed(0);
    }, 50);
    return () => window.clearInterval(id);
  }, [speed, view]);
  useEffect(() => {
    if (!present) return;
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        presentation(false);
        return;
      }
      const delta = ['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)
        ? -1
        : ['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)
          ? 1
          : 0;
      if (delta) {
        e.preventDefault();
        selectPage(Math.max(0, Math.min(pages.length - 1, selected + delta)));
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [present, pages.length, selected, selectPage]);
  return {
    ...nav,
    layers,
    setLayers,
    pin,
    setPin,
    fieldType,
    setFieldType,
    page,
    tab,
    setTab,
    pan,
    setPan,
    night,
    setNight,
    spread,
    setSpread,
    hide,
    hideMarks,
    fit,
    setFit,
    speed,
    setSpeed,
    highlight,
    highlightFields,
    present,
    presentation,
  };
}
