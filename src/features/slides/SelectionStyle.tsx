import { useRef, useState } from 'react';
import type { Deck, Item } from './model';
import { paintText } from './selectionStyle';
export default function SelectionStyle({
  item,
  slide,
  change,
}: {
  item?: Item;
  slide: string;
  change: (fn: (d: Deck) => Deck) => void;
}) {
  const [color, pick] = useState('#fff090'),
    [msg, say] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);
  if (!item?.text || item.kind !== 'text') return null;
  function apply(patch: Parameters<typeof paintText>[3]) {
    const box = ref.current;
    if (!item || !box) return;
    try {
      const runs = paintText(item, box.selectionStart, box.selectionEnd, patch);
      change((d) => ({
        ...d,
        slides: d.slides.map((s) =>
          s.id !== slide
            ? s
            : { ...s, items: s.items.map((o) => (o.id === item.id ? { ...o, runs } : o)) },
        ),
      }));
      say('Updated selected text.');
    } catch (e) {
      say(e instanceof Error ? e.message : 'Check the selection.');
    }
  }
  return (
    <details>
      <summary>Format part of the text</summary>
      <label>
        Select words to style
        <textarea readOnly ref={ref} value={item.text} rows={3} />
      </label>
      <label>
        Highlight color
        <input type="color" value={color} onChange={(e) => pick(e.target.value)} />
      </label>
      <button onClick={() => apply({ highlight: color })}>Highlight selection</button>
      <button onClick={() => apply({ highlight: undefined })}>Remove highlight</button>
      <button onClick={() => apply({ baseline: 30 })}>Superscript</button>
      <button onClick={() => apply({ baseline: -25 })}>Subscript</button>
      <button onClick={() => apply({ baseline: undefined })}>Normal baseline</button>
      <p role="status">{msg}</p>
    </details>
  );
}
