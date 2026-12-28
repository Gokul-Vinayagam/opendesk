import { useEffect, useState } from 'react';
import type { Slide, Item } from './model';
import {
  CopyPlus,
  AlignHorizontalJustifyCenter,
  AlignVerticalJustifyCenter,
  Copy,
  ClipboardPaste,
  Paintbrush,
} from 'lucide-react';
export default function Layers({
  slide,
  selected,
  select,
  edit,
  notify,
}: {
  slide: Slide;
  selected: string;
  select: (id: string) => void;
  edit: (fn: (s: Slide) => Slide) => void;
  notify: (message: string) => void;
}) {
  // Scope the clipboard to this deck. Never read or overwrite the system clipboard.
  const [clip, setClip] = useState<Item>();
  const chosen = slide.items.find((o) => o.id === selected);
  const full = slide.items.length >= 200;
  const patch = (values: Partial<Item>) =>
    edit((s) => ({
      ...s,
      items: s.items.map((o) => (o.id === selected ? { ...o, ...values } : o)),
    }));
  const copy = () => {
    if (!chosen) return;
    setClip(chosen);
    notify('Object copied. Paste it on any slide in this presentation.');
  };
  const paste = (source?: Item) => {
    if (!source || full) return;
    const offset = slide.items.some((o) => o.x === source.x && o.y === source.y) ? 24 : 0;
    const next = {
      ...structuredClone(source),
      id: crypto.randomUUID(),
      x: Math.min(source.x + offset, 1280 - source.width),
      y: Math.min(source.y + offset, 720 - source.height),
    };
    edit((s) => ({ ...s, items: [...s.items, next] }));
    select(next.id);
    notify('');
  };
  const style = () => {
    if (!clip || !chosen) return;
    const { color, fill, fontSize, bold, align, italic, vertical, transparent, face } = clip;
    patch({ color, fill, fontSize, bold, align, italic, vertical, transparent, face });
    notify('');
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.altKey || document.querySelector('dialog[open]'))
        return;
      const target = e.target;
      if (
        !(target instanceof HTMLElement) ||
        target.closest('textarea,input,select,[contenteditable],audio,video,[role=tablist]')
      )
        return;
      if (!target.closest('.slides-editor') && target !== document.body) return;
      if (!window.getSelection()?.isCollapsed) return;
      if (e.key === 'Escape' && chosen) {
        select('');
        return;
      }
      if (!e.ctrlKey && !e.metaKey) return;
      const command = e.key.toLowerCase();
      if (command === 'c' && chosen && !e.shiftKey) copy();
      else if (command === 'v' && clip && !e.shiftKey && !full) paste(clip);
      else if (command === 'd' && chosen && !e.shiftKey && !full) paste(chosen);
      else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  });
  return (
    <div className="slide-tools">
      <label>
        Object layer
        <select
          aria-label="Object layer"
          value={chosen?.id ?? ''}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">Select an object</option>
          {slide.items
            .map((o, i) => (
              <option key={o.id} value={o.id}>
                {i + 1} · {o.kind} · {o.text.slice(0, 38)}
              </option>
            ))
            .reverse()}
        </select>
      </label>
      <button disabled={!chosen} onClick={() => chosen && patch({ x: (1280 - chosen.width) / 2 })}>
        <AlignHorizontalJustifyCenter size={17} /> Center horizontally
      </button>
      <button disabled={!chosen} onClick={() => chosen && patch({ y: (720 - chosen.height) / 2 })}>
        <AlignVerticalJustifyCenter size={17} /> Center vertically
      </button>
      <button
        disabled={!chosen || full}
        title="Duplicate object (Ctrl or ⌘ + D)"
        onClick={() => paste(chosen)}
      >
        <CopyPlus size={17} /> Duplicate object
      </button>
      <button disabled={!chosen} title="Copy object (Ctrl or ⌘ + C)" onClick={copy}>
        <Copy size={17} /> Copy object
      </button>
      <button
        disabled={!clip || full}
        title="Paste object (Ctrl or ⌘ + V)"
        onClick={() => paste(clip)}
      >
        <ClipboardPaste size={17} /> Paste object
      </button>
      {clip &&
        chosen &&
        clip.kind === chosen.kind &&
        chosen.id !== clip.id &&
        ['text', 'rect', 'ellipse', 'table', 'chart'].includes(chosen.kind) && (
          <button onClick={style}>
            <Paintbrush size={17} /> Paste formatting
          </button>
        )}
    </div>
  );
}
