import { Extension, Mark, type Editor } from '@tiptap/core';
export const tags = [
  'comment',
  'bookmark',
  'caption',
  'indexTerm',
  'citation',
  'reference',
] as const;
export const annotation = tags.map((name) =>
  Mark.create({
    name,
    inclusive: false,
    excludes: '',
    addAttributes() {
      return { uid: { default: '' }, label: { default: '' } };
    },
    renderHTML({ mark }) {
      return ['span', { 'data-writer-tag': name, 'data-uid': String(mark.attrs.uid) }, 0];
    },
  }),
);
export function ranges(e: Editor, kind: string) {
  type Entry = { from: number; to: number; label: string; id: string; text: string };
  const found = new Map<string, Entry>();
  e.state.doc.descendants((n, pos) => {
    for (const m of n.marks) {
      if (m.type.name !== kind) continue;
      const id = String(m.attrs.uid);
      const row = found.get(id) ?? {
        from: pos,
        to: pos,
        label: String(m.attrs.label),
        id,
        text: '',
      };
      row.to = pos + n.nodeSize;
      row.text += n.text ?? '';
      found.set(id, row);
    }
  });
  return [...found.values()];
}
export function tag(e: Editor, kind: string, label: string, content?: string) {
  const uid = crypto.randomUUID();
  if (content)
    return e
      .chain()
      .focus()
      .insertContent({
        type: 'text',
        text: content,
        marks: [{ type: kind, attrs: { uid, label } }],
      })
      .run();
  if (e.state.selection.empty) return false;
  return e.chain().focus().setMark(kind, { uid, label }).run();
}
export function clearTag(e: Editor, kind: string, id: string) {
  const { tr, doc } = e.state;
  doc.descendants((n, pos) => {
    for (const m of n.marks)
      if (m.type.name === kind && m.attrs.uid === id) tr.removeMark(pos, pos + n.nodeSize, m);
  });
  e.view.dispatch(tr);
}
export const formatting = Extension.create({
  name: 'deskFormatting',
  addGlobalAttributes() {
    return [
      {
        types: ['paragraph', 'heading'],
        attributes: {
          drop: { default: false, renderHTML: (a) => (a.drop ? { 'data-drop': 'yes' } : {}) },
          frame: {
            default: false,
            renderHTML: (a) => (a.frame ? { style: 'border:1px solid #718399;padding:8px' } : {}),
          },
          shade: {
            default: null,
            renderHTML: (a) =>
              /^#[a-f0-9]{6}$/i.test(a.shade) ? { style: 'background-color:' + a.shade } : {},
          },
          spaced: {
            default: false,
            renderHTML: (a) => (a.spaced ? { style: 'letter-spacing:0.12em' } : {}),
          },
        },
      },
    ];
  },
});
