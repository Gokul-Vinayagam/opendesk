import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignRight,
  AlignCenter,
  Paintbrush,
  Copy,
  ClipboardPaste,
  List,
  ListOrdered,
  Scissors,
  RemoveFormatting,
  IndentIncrease,
  IndentDecrease,
} from 'lucide-react';
import { useDesk } from './context';
import { item } from '../model';
import { fonts, listText, look } from './format';
export function Home() {
  const { o, patch, clip, copy, edit, insert, setSelected } = useDesk();
  function paste() {
    if (!clip) return;
    insert({
      ...structuredClone(clip),
      id: crypto.randomUUID(),
      x: Math.min(clip.x + 20, 1280 - clip.width),
      y: Math.min(clip.y + 20, 720 - clip.height),
    });
  }
  return (
    <>
      <div className="sd-pairs">
        {(
          [
            ['Copy selection', Copy, () => copy(o), !o],
            [
              'Cut selection',
              Scissors,
              () => {
                if (o) {
                  copy(o);
                  edit((s) => ({ ...s, items: s.items.filter((n) => n.id !== o.id) }));
                  setSelected('');
                }
              },
              !o,
            ],
            ['Paste selection', ClipboardPaste, paste, !clip],
            ['Format painter', Paintbrush, () => clip && patch(look(clip)), !o || !clip],
          ] as const
        ).map(([name, Icon, act, off]) => (
          <button title={name} aria-label={name} key={name} disabled={off} onClick={act}>
            <Icon size={17} />
          </button>
        ))}
      </div>
      <fieldset className="sd-font" disabled={!o}>
        <div>
          <select
            aria-label="Typeface"
            value={o?.face ?? 'Arial'}
            onChange={(v) => patch({ face: v.target.value })}
          >
            {[...new Set([o?.face ?? 'Arial', ...fonts])].map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
          <input
            aria-label="Type size"
            type="number"
            min="8"
            max="144"
            key={o?.id + '-' + o?.fontSize}
            defaultValue={o?.fontSize ?? 40}
            onBlur={(v) => {
              const n = Number(v.target.value);
              if (n >= 8 && n <= 144 && n !== o?.fontSize) patch({ fontSize: n });
              else v.target.value = String(o?.fontSize ?? 40);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
          />
          <button
            title="Clear formatting"
            aria-label="Clear formatting"
            onClick={() => patch(look(item()))}
          >
            <RemoveFormatting size={16} />
          </button>
        </div>
        <div>
          {(
            [
              ['bold', Bold],
              ['italic', Italic],
              ['underline', Underline],
              ['strike', Strikethrough],
            ] as const
          ).map(([name, Icon]) => (
            <button
              key={name}
              title={name}
              aria-label={'Toggle ' + name}
              aria-pressed={!!o?.[name]}
              onClick={() => patch({ [name]: !o?.[name] })}
            >
              <Icon size={16} />
            </button>
          ))}
          <input
            aria-label="Font ink"
            type="color"
            value={o?.color ?? '#102635'}
            onChange={(e) => patch({ color: e.target.value })}
          />
          <input
            aria-label="Object background"
            type="color"
            value={o?.fill ?? '#ffffff'}
            onChange={(e) => patch({ fill: e.target.value, transparent: false })}
          />
        </div>
      </fieldset>
      <fieldset disabled={!o} className="sd-font">
        <div>
          {[List, ListOrdered].map((Icon, i) => (
            <button
              key={i}
              title={i ? 'Numbering' : 'Bullets'}
              aria-label={i ? 'Numbering' : 'Bullets'}
              onClick={() => patch({ text: listText(o!.text, !!i) })}
            >
              <Icon size={16} />
            </button>
          ))}
          {[IndentDecrease, IndentIncrease].map((Icon, i) => (
            <button
              key={i}
              aria-label={i ? 'Indent' : 'Outdent'}
              title={i ? 'Indent' : 'Outdent'}
              onClick={() =>
                patch({ text: o!.text.replace(/^ */gm, (t) => (i ? '  ' + t : t.slice(2))) })
              }
            >
              <Icon size={16} />
            </button>
          ))}
        </div>
        <div>
          {(
            [
              ['left', AlignLeft],
              ['center', AlignCenter],
              ['right', AlignRight],
            ] as const
          ).map(([align, Icon]) => (
            <button
              key={align}
              title={align}
              aria-label={'Align ' + align}
              aria-pressed={o?.align === align}
              onClick={() => patch({ align })}
            >
              <Icon size={16} />
            </button>
          ))}
        </div>
      </fieldset>
    </>
  );
}
