import { createContext, useContext, useState, useRef } from 'react';
import type { Deck, Slide, Item } from '../model';
import { showOrder } from '../show';
export type Control = {
  d: Deck;
  s: Slide;
  selected: string;
  setSelected: (id: string) => void;
  setActive: (id: string) => void;
  change: (fn: (d: Deck) => Deck) => boolean;
  edit: (fn: (s: Slide) => Slide) => boolean;
  update: (key: string, patch: Partial<Item>) => boolean;
  busy: boolean;
  task: (run: (signal: AbortSignal) => Promise<void>) => Promise<void>;
  saveOutput: (blob: Blob, name: string) => Promise<void>;
  exportHost: React.RefObject<HTMLDivElement>;
  say: (s: string) => void;
  error: (s: string) => void;
  start: (n: number) => void;
};
export function useWorkspace() {
  const [panel, open] = useState(''),
    [tab, choose] = useState('Home'),
    [options, set] = useState<string[]>([]),
    [zoom, scale] = useState(100),
    [session, play] = useState<{
      deck: Deck;
      start: number;
      notes?: boolean;
      countdown?: number;
      rehearse?: boolean;
      read?: boolean;
    }>();
  const [motion, paint] = useState<Item['animation']>();
  const [clip, copy] = useState<Item>();
  const anchor = useRef<HTMLButtonElement>(null);
  const toggle = (v: string) => set((a) => (a.includes(v) ? a.filter((x) => x !== v) : [...a, v]));
  return {
    tab,
    choose,
    panel,
    open,
    options,
    toggle,
    zoom,
    scale,
    session,
    play,
    motion,
    paint,
    clip,
    copy,
    anchor,
  };
}
export const Desk = createContext<(Control & ReturnType<typeof useWorkspace>) | null>(null);
export function useDesk() {
  const x = useContext(Desk)!;
  const { s, d, setSelected, setActive, edit, open, selected, update, choose } = x;
  const o = s.items.find((i) => i.id === selected);
  const go = (id: string) => {
    setActive(id);
    setSelected('');
  };
  const insert = (...a: Item[]) => {
    if (edit((v) => ({ ...v, items: [...v.items, ...a] }))) {
      setSelected(a[0].id);
      open('');
    }
  };
  const add = (...pages: Slide[]) => {
    if (!pages.length) return;
    if (
      x.change((v) => {
        const slides = v.slides.slice();
        slides.splice(slides.findIndex((t) => t.id === s.id) + 1, 0, ...pages);
        return { ...v, slides };
      })
    ) {
      go(pages[0].id);
      open('');
    }
  };
  const patch = (p: Partial<Item>) => o && update(o.id, p);
  const run = (name: string) => {
    const area = document.querySelector<HTMLElement>('.deck-main');
    switch (name) {
      case 'From beginning':
        if (showOrder(d).length) x.start(0);
        else x.error('Unhide a slide first.');
        break;
      case 'From current':
        if (!s.hidden) x.start(d.slides.indexOf(s));
        else x.error('Unhide this slide first.');
        break;
      case 'Speaker view':
      case 'Rehearse timings':
      case 'Narrated show':
        if (!showOrder(d).length) x.error('Unhide a slide first.');
        else
          x.play({
            deck:
              name === 'Rehearse timings'
                ? { ...d, loop: false, slides: d.slides.map((i) => ({ ...i, advance: undefined })) }
                : d,
            start: name === 'Rehearse timings' ? 0 : d.slides.indexOf(s),
            notes: name === 'Speaker view',
            rehearse: name === 'Rehearse timings',
            read: name === 'Narrated show',
          });
        break;
      case 'Notes page':
        area
          ?.querySelector('textarea[placeholder="Add speaker notes"]')
          ?.closest('label')
          ?.classList.toggle('sd-notes');
        area?.querySelector<HTMLTextAreaElement>('.deck-notes textarea')?.focus();
        break;
      case 'Animation pane': {
        const t = area?.querySelector('details.slide-timeline');
        if (t instanceof HTMLDetailsElement) {
          t.open = true;
          t.scrollIntoView({ block: 'nearest' });
        } else x.say('Select an object and choose an entrance first.');
        break;
      }
      case 'Normal':
        x.scale(100);
        choose('Home');
        setSelected('');
        break;
      case 'Fit to window':
        x.scale(100);
        break;
      case 'Slide master':
        choose('Design');
        setTimeout(() => document.querySelector<HTMLButtonElement>('.deck-master-btn')?.click(), 0);
        break;
      case 'Task pane':
        choose('Layers');
        break;
      case 'Reading view':
        x.play({
          deck: {
            ...d,
            slides: d.slides.map((v) => ({ ...v, hidden: false, advance: undefined })),
          },
          start: d.slides.indexOf(s),
        });
        break;
      case 'New window':
        window.open(location.href, '_blank', 'noopener,noreferrer');
        x.say('Use one editing window at a time to avoid conflicting saves.');
        break;
      case 'Export PDF':
        choose('Export');
        setTimeout(
          () =>
            document
              .querySelector<HTMLButtonElement>(
                '.deck-ribbon [role=tabpanel]:not([hidden]) [data-format="PDF"]',
              )
              ?.click(),
          0,
        );
        break;
      default:
        open(name);
        return;
    }
    open('');
  };
  return { ...x, run, o, go, patch, add, insert, close: () => open('') };
}
