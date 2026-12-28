import { useState } from 'react';
import { useTools } from './context';
import { notes } from '../inspect';
export function NotesPanel() {
  const { e, panel, close } = useTools();
  const [value, set] = useState('');
  const end = panel === 'Endnote';
  const items: { text: string; pos: number; number: number }[] = [];
  e.state.doc.descendants((n, pos) => {
    if (n.type.name === 'note' && !!n.attrs.end === end)
      items.push({ pos, text: String(n.attrs.text), number: Number(n.attrs.number) });
  });
  const at = e.state.selection.from;
  function jump(pos: number) {
    e.chain().setNodeSelection(pos).scrollIntoView().run();
    close();
  }
  return (
    <>
      <p>
        {end
          ? 'Endnotes appear at the end of the document.'
          : 'DOCX places footnotes on their pages. Writer and PDF collect notes at the end.'}
      </p>
      <label>
        Note text
        <textarea value={value} onChange={(v) => set(v.target.value)} />
      </label>
      <button
        disabled={!value.trim()}
        onClick={() => {
          e.commands.insertContent({
            type: 'note',
            attrs: { text: value, end, number: Math.max(0, ...notes(e).map((n) => n.number)) + 1 },
          });
          close();
        }}
      >
        Insert {panel.toLowerCase()}
      </button>
      {items.length > 0 && (
        <div className="wd-row">
          <button
            onClick={() =>
              jump(([...items].reverse().find((n) => n.pos < at) ?? items[items.length - 1]).pos)
            }
          >
            Previous note
          </button>
          <button onClick={() => jump((items.find((n) => n.pos > at) ?? items[0]).pos)}>
            Next note
          </button>
        </div>
      )}
      {items.map((n) => (
        <button key={n.pos} onClick={() => jump(n.pos)}>
          {n.number}. {n.text}
        </button>
      ))}
    </>
  );
}
