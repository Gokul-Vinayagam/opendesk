import type { Editor } from '@tiptap/core';
import {
  ChevronDown,
  MoveVertical,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  IndentIncrease,
  IndentDecrease,
} from 'lucide-react';
import Tool from './Tool';
const alignments = [
  ['left', AlignLeft],
  ['center', AlignCenter],
  ['right', AlignRight],
  ['justify', AlignJustify],
] as const;
export default function ParagraphTools({ editor: e }: { editor: Editor }) {
  const block = e.isActive('heading') ? 'heading' : 'paragraph';
  const level = block === 'heading' ? Number(e.getAttributes(block).level) : 0;
  const applyStyle = (n: number) =>
    n
      ? e
          .chain()
          .focus()
          .setHeading({ level: n as 1 | 2 | 3 })
          .run()
      : e.chain().focus().setParagraph().run();
  const indent = (d: number) =>
    e
      .chain()
      .focus()
      .updateAttributes(block, {
        indent: Math.max(0, Math.min(8, Number(e.getAttributes(block).indent || 0) + d)),
      })
      .run();
  return (
    <>
      {' '}
      <div className="w-group w-paragraph">
        <div className="w-row">
          <Tool
            icon={List}
            label="Bullets"
            active={e.isActive('bulletList')}
            press={() => e.chain().focus().toggleBulletList().run()}
          />
          <Tool
            icon={ListOrdered}
            label="Numbered list"
            active={e.isActive('orderedList')}
            press={() => e.chain().focus().toggleOrderedList().run()}
          />
          <Tool icon={IndentDecrease} label="Outdent" press={() => indent(-1)} />
          <Tool icon={IndentIncrease} label="Indent" press={() => indent(1)} />
        </div>
        <div className="w-row">
          {alignments.map(([a, icon]) => (
            <Tool
              key={a}
              icon={icon}
              label={'Align ' + a}
              active={(e.getAttributes(block).textAlign ?? 'left') === a}
              press={() => e.chain().focus().setTextAlign(a).run()}
            />
          ))}
        </div>
        <label className="w-spacing" title="Line spacing">
          <MoveVertical size={16} />{' '}
          <select
            aria-label="Line spacing"
            value={String(e.getAttributes(block).lineHeight || '1.5')}
            onChange={(v) =>
              e.chain().focus().updateAttributes(block, { lineHeight: v.target.value }).run()
            }
          >
            {['1', '1.15', '1.5', '2', '2.5'].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="w-group w-styles">
        {[0, 1, 2].map((n) => (
          <button
            key={n}
            aria-pressed={level === n}
            onMouseDown={(v) => v.preventDefault()}
            onClick={() => applyStyle(n)}
          >
            {n ? 'Heading ' + n : 'Normal'}
          </button>
        ))}
        <label title="More styles">
          <ChevronDown size={16} />
          <select
            aria-label="Style"
            value={level}
            onChange={(v) => applyStyle(Number(v.target.value))}
          >
            {[0, 1, 2, 3].map((n) => (
              <option value={n} key={n}>
                {n ? 'Heading ' + n : 'Normal'}
              </option>
            ))}
          </select>
        </label>
      </div>
    </>
  );
}
