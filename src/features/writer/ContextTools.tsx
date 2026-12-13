import type { Editor } from '@tiptap/core';
export default function ContextTools({ editor: e }: { editor: Editor }) {
  if (e.isActive('note'))
    return (
      <div className="writer-context">
        <label>
          Selected note
          <input
            value={String(e.getAttributes('note').text || '')}
            onChange={(v) => e.chain().updateAttributes('note', { text: v.target.value }).run()}
          />
        </label>
        <button onClick={() => e.chain().focus().deleteSelection().run()}>Delete note</button>
      </div>
    );
  if (e.isActive('table'))
    return (
      <div className="writer-context" aria-label="Table tools">
        <strong>Table</strong>
        <button onClick={() => e.chain().focus().addRowAfter().run()}>Add row</button>
        <button onClick={() => e.chain().focus().addColumnAfter().run()}>Add column</button>
        <button onClick={() => e.chain().focus().deleteRow().run()}>Delete row</button>
        <button onClick={() => e.chain().focus().deleteColumn().run()}>Delete column</button>
        <button onClick={() => e.chain().focus().mergeCells().run()}>Merge cells</button>
        <button onClick={() => e.chain().focus().splitCell().run()}>Split cell</button>
        <button onClick={() => e.chain().focus().toggleHeaderRow().run()}>Header row</button>
        <label>
          Cell background
          <input
            type="color"
            defaultValue="#eaf2ee"
            onChange={(v) =>
              e.chain().focus().setCellAttribute('backgroundColor', v.target.value).run()
            }
          />
        </label>
        <button onClick={() => e.chain().focus().deleteTable().run()}>Delete table</button>
      </div>
    );
  const type = e.isActive('image') ? 'image' : e.isActive('shape') ? 'shape' : undefined;
  if (type) {
    const attrs = e.getAttributes(type);
    return (
      <div className="writer-context" aria-label="Object tools">
        <strong>{type}</strong>
        {['width', 'height'].map((key) => (
          <label key={key}>
            {key}
            <input
              aria-label={'Object ' + key}
              type="number"
              min="24"
              max="1200"
              value={Number(attrs[key]) || 160}
              onChange={(v) =>
                e
                  .chain()
                  .focus()
                  .updateAttributes(type, {
                    [key]: Math.max(24, Math.min(1200, Number(v.target.value))),
                  })
                  .run()
              }
            />
          </label>
        ))}
        {type === 'image' ? (
          <>
            <label>
              Image description
              <input
                value={String(attrs.alt || '')}
                onChange={(v) => e.chain().updateAttributes('image', { alt: v.target.value }).run()}
              />
            </label>
            {['left', 'center', 'right'].map((align) => (
              <button
                key={align}
                onClick={() => e.chain().focus().updateAttributes('image', { align }).run()}
              >
                Image {align}
              </button>
            ))}
          </>
        ) : (
          <label>
            Shape color
            <input
              type="color"
              value={String(attrs.color || '#315da8')}
              onChange={(v) =>
                e.chain().focus().updateAttributes('shape', { color: v.target.value }).run()
              }
            />
          </label>
        )}
        <button onClick={() => e.chain().focus().deleteSelection().run()}>Delete object</button>
      </div>
    );
  }
  if (e.state.selection.empty) return null;
  return (
    <div className="writer-context" aria-label="Selection toolbar">
      <span>Selection</span>
      <button onClick={() => e.chain().focus().toggleBold().run()}>Bold selection</button>
      <button onClick={() => e.chain().focus().toggleItalic().run()}>Italic selection</button>
      <button onClick={() => e.chain().focus().toggleHighlight().run()}>Highlight selection</button>
    </div>
  );
}
