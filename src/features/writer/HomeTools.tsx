import { useTools } from './desk/context';
import ParagraphTools from './ParagraphTools';
import { useState } from 'react';
import type { Editor } from '@tiptap/core';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  RemoveFormatting,
  Highlighter,
  Type,
  Subscript,
  Superscript,
  AArrowDown,
  AArrowUp,
  Undo2,
  Redo2,
  Ellipsis,
  Search,
  SpellCheck,
} from 'lucide-react';
import Tool from './Tool';
import ClipboardTools from './ClipboardTools';
const sizes = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 32, 36, 40, 48, 56, 64, 72];
const fonts = ['DM Sans', 'Manrope', 'Arial', 'Georgia', 'Times New Roman', 'Courier New'];
export default function HomeTools({
  editor: e,
  find,
  error,
  spell,
  toggleSpell,
}: {
  editor: Editor;
  find: () => void;
  error: (msg: string) => void;
  spell: boolean;
  toggleSpell: () => void;
}) {
  const { open } = useTools();
  const [more, setMore] = useState(false);
  const attr = e.getAttributes('textStyle');
  const size = parseInt(String(attr.fontSize || '16'));
  const step = (up: boolean) =>
    e
      .chain()
      .focus()
      .setFontSize(
        ((up ? sizes.find((n) => n > size) : [...sizes].reverse().find((n) => n < size)) ?? size) +
          'px',
      )
      .run();
  return (
    <div className="w-home" data-more={more}>
      <ClipboardTools editor={e} error={error} />
      <div className="w-group w-type">
        <div className="w-row">
          <select
            aria-label="Font"
            title="Font"
            value={String(attr.fontFamily || 'DM Sans')}
            onChange={(v) => e.chain().focus().setFontFamily(v.target.value).run()}
          >
            {fonts.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
          <select
            aria-label="Size"
            title="Font size (px)"
            value={size}
            onChange={(v) =>
              e
                .chain()
                .focus()
                .setFontSize(v.target.value + 'px')
                .run()
            }
          >
            {sizes.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          <div className="w-mobile-history">
            <Tool
              icon={Undo2}
              label="Undo"
              disabled={!e.can().undo()}
              press={() => e.chain().focus().undo().run()}
            />
            <Tool
              icon={Redo2}
              label="Redo"
              disabled={!e.can().redo()}
              press={() => e.chain().focus().redo().run()}
            />
          </div>
          <Tool
            icon={AArrowUp}
            label="Increase font size"
            disabled={size >= 72}
            press={() => step(true)}
          />
          <Tool
            icon={AArrowDown}
            label="Decrease font size"
            disabled={size <= 8}
            press={() => step(false)}
          />
          <Tool
            icon={RemoveFormatting}
            label="Clear formatting"
            press={() => e.chain().focus().unsetAllMarks().clearNodes().run()}
          />
        </div>
        <div className="w-row">
          <Tool
            icon={Bold}
            label="Bold"
            shortcut="Ctrl+B"
            active={e.isActive('bold')}
            press={() => e.chain().focus().toggleBold().run()}
          />
          <Tool
            icon={Italic}
            label="Italic"
            shortcut="Ctrl+I"
            active={e.isActive('italic')}
            press={() => e.chain().focus().toggleItalic().run()}
          />
          <Tool
            icon={Underline}
            label="Underline"
            shortcut="Ctrl+U"
            active={e.isActive('underline')}
            press={() => e.chain().focus().toggleUnderline().run()}
          />
          <Tool
            icon={Strikethrough}
            label="Strike"
            active={e.isActive('strike')}
            press={() => e.chain().focus().toggleStrike().run()}
          />
          <Tool
            icon={Superscript}
            label="Superscript"
            active={e.isActive('superscript')}
            press={() => e.chain().focus().toggleSuperscript().run()}
          />
          <Tool
            icon={Subscript}
            label="Subscript"
            active={e.isActive('subscript')}
            press={() => e.chain().focus().toggleSubscript().run()}
          />
          <label
            className="w-color"
            title="Highlight"
            style={
              {
                '--sample': String(e.getAttributes('highlight').color || '#ffe45b'),
              } as React.CSSProperties
            }
          >
            <Highlighter size={16} />
            <input
              aria-label="Highlight"
              type="color"
              defaultValue="#ffe45b"
              onChange={(v) => e.chain().focus().setHighlight({ color: v.target.value }).run()}
            />
          </label>
          <label
            className="w-color"
            title="Text color"
            style={{ '--sample': String(attr.color || '#202824') } as React.CSSProperties}
          >
            <Type size={16} />
            <input
              aria-label="Text color"
              type="color"
              value={String(attr.color || '#202824')}
              onChange={(v) => e.chain().focus().setColor(v.target.value).run()}
            />
          </label>
          <button
            className="w-command w-more"
            aria-label="More formatting"
            title="More formatting"
            aria-expanded={more}
            onClick={() => setMore(!more)}
          >
            <Ellipsis size={19} />
          </button>
        </div>
      </div>
      <ParagraphTools editor={e} />
      <button
        className="w-command wd-extra"
        aria-label="Formatting"
        title="Formatting and selection"
        onClick={() => open('Formatting')}
      >
        <Ellipsis size={17} />
      </button>
      <div className="w-group w-proof">
        <Tool icon={Search} caption label="Find" shortcut="Ctrl+F" press={find} />
        <Tool icon={SpellCheck} caption label="Spelling" active={spell} press={toggleSpell} />
      </div>
    </div>
  );
}
