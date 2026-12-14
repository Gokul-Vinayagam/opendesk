import type { Editor } from '@tiptap/core';
export default function HomeTools({ editor: e }: { editor: Editor }) {
  const button = (label: string, action: () => void, active = false) => (
    <button key={label} title={label} aria-pressed={active} onClick={action}>
      {label}
    </button>
  );
  const attr = e.getAttributes('textStyle');
  const indent = (delta: number) => {
    const name = e.isActive('heading') ? 'heading' : 'paragraph';
    e.chain()
      .focus()
      .updateAttributes(name, {
        indent: Math.max(0, Math.min(8, Number(e.getAttributes(name).indent || 0) + delta)),
      })
      .run();
  };
  return (
    <>
      {button('Undo', () => {
        e.chain().focus().undo().run();
      })}
      {button('Redo', () => {
        e.chain().focus().redo().run();
      })}
      <label>
        Style
        <select
          aria-label="Style"
          value={e.isActive('heading') ? String(e.getAttributes('heading').level) : '0'}
          onChange={(v) => {
            const level = Number(v.target.value);
            if (level)
              e.chain()
                .focus()
                .setHeading({ level: level as 1 | 2 | 3 })
                .run();
            else e.chain().focus().setParagraph().run();
          }}
        >
          <option value="0">Normal</option>
          {[1, 2, 3].map((n) => (
            <option key={n} value={n}>
              Heading {n}
            </option>
          ))}
        </select>
      </label>
      <label>
        Font
        <select
          aria-label="Font"
          value={String(attr.fontFamily || 'DM Sans')}
          onChange={(v) => e.chain().focus().setFontFamily(v.target.value).run()}
        >
          {['DM Sans', 'Manrope', 'Arial', 'Georgia', 'Times New Roman', 'Courier New'].map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      </label>
      <label>
        Size
        <select
          aria-label="Size"
          value={String(attr.fontSize || '16px')}
          onChange={(v) => e.chain().focus().setFontSize(v.target.value).run()}
        >
          {[10, 12, 14, 16, 18, 20, 24, 32, 40, 48].map((n) => (
            <option key={n} value={n + 'px'}>
              {n}
            </option>
          ))}
        </select>
      </label>
      {button(
        'Bold',
        () => {
          e.chain().focus().toggleBold().run();
        },
        e.isActive('bold'),
      )}
      {button(
        'Italic',
        () => {
          e.chain().focus().toggleItalic().run();
        },
        e.isActive('italic'),
      )}
      {button(
        'Underline',
        () => {
          e.chain().focus().toggleUnderline().run();
        },
        e.isActive('underline'),
      )}
      {button(
        'Strike',
        () => {
          e.chain().focus().toggleStrike().run();
        },
        e.isActive('strike'),
      )}
      <label>
        Text color
        <input
          type="color"
          value={String(attr.color || '#202824')}
          onChange={(v) => e.chain().focus().setColor(v.target.value).run()}
        />
      </label>
      <label>
        Highlight
        <input
          type="color"
          defaultValue="#fff3a3"
          onChange={(v) => e.chain().focus().setHighlight({ color: v.target.value }).run()}
        />
      </label>
      {['left', 'center', 'right', 'justify'].map((a) =>
        button(
          'Align ' + a,
          () => {
            e.chain().focus().setTextAlign(a).run();
          },
          e.isActive({ textAlign: a }),
        ),
      )}
      {button(
        'Bullets',
        () => {
          e.chain().focus().toggleBulletList().run();
        },
        e.isActive('bulletList'),
      )}
      {button(
        'Numbered list',
        () => {
          e.chain().focus().toggleOrderedList().run();
        },
        e.isActive('orderedList'),
      )}
      {button('Indent', () => indent(1))}
      {button('Outdent', () => indent(-1))}
      <label>
        Line spacing
        <select
          value={String(
            e.getAttributes(e.isActive('heading') ? 'heading' : 'paragraph').lineHeight || '1.5',
          )}
          onChange={(v) =>
            e
              .chain()
              .focus()
              .updateAttributes(e.isActive('heading') ? 'heading' : 'paragraph', {
                lineHeight: v.target.value,
              })
              .run()
          }
        >
          {['1', '1.15', '1.5', '2', '2.5'].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      {button(
        'Superscript',
        () => {
          e.chain().focus().toggleSuperscript().run();
        },
        e.isActive('superscript'),
      )}
      {button(
        'Subscript',
        () => {
          e.chain().focus().toggleSubscript().run();
        },
        e.isActive('subscript'),
      )}
      {button('Clear formatting', () => {
        e.chain().focus().unsetAllMarks().clearNodes().run();
      })}
    </>
  );
}
