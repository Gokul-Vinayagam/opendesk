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
  const [face, setFace] = useState('Arial'),
    [size, setSize] = useState('24'),
    [ink, setInk] = useState('#202020'),
    [space, track] = useState('0'),
    [color, pick] = useState('#fff090'),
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
      <label>
        Character spacing (pt)
        <input
          type="number"
          min={-10}
          max={100}
          step={0.1}
          value={space}
          onChange={(e) => track(e.target.value)}
        />
      </label>
      <button
        disabled={!space || +space < -10 || +space > 100}
        onClick={() => apply({ spacing: +space || undefined })}
      >
        Apply spacing
      </button>
      <label>
        Text color
        <input type="color" value={ink} onChange={(e) => setInk(e.target.value)} />
      </label>
      <button onClick={() => apply({ color: ink })}>Apply text color</button>
      <label>
        Selection typeface
        <select value={face} onChange={(e) => setFace(e.target.value)}>
          {[
            'Arial',
            'Georgia',
            'Times New Roman',
            'Courier New',
            'Verdana',
            'DM Sans',
            'Tahoma',
            'Trebuchet MS',
          ].map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      </label>
      <button onClick={() => apply({ face })}>Apply typeface</button>
      <label>
        Selection size (pt)
        <input
          type="number"
          min="6"
          max="108"
          value={size}
          onChange={(e) => setSize(e.target.value)}
        />
      </label>
      <button
        disabled={!size || +size < 6 || +size > 108}
        onClick={() => apply({ size: +size / 0.75 })}
      >
        Apply size
      </button>
      <button onClick={() => apply({ strike: true })}>Strike selection</button>
      <button onClick={() => apply({ bold: true })}>Bold selection</button>
      <button onClick={() => apply({ italic: true })}>Italic selection</button>
      <button onClick={() => apply({ underline: true })}>Underline selection</button>
      <button
        onClick={() =>
          apply({
            bold: undefined,
            italic: undefined,
            underline: undefined,
            strike: undefined,
            highlight: undefined,
            baseline: undefined,
            face: undefined,
            size: undefined,
            color: undefined,
            spacing: undefined,
          })
        }
      >
        Reset selection to box style
      </button>
      <p role="status">{msg}</p>
    </details>
  );
}
