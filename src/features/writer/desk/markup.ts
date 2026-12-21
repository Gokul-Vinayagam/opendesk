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
export function anchorFor(e: Editor, kind: string) {
  const { from, to, empty, $from } = e.state.selection;
  const paragraph = kind === 'comment' && empty && $from.parent.isTextblock;
  return { from: paragraph ? $from.start() : from, to: paragraph ? $from.end() : to, paragraph };
}
export function tag(
  e: Editor,
  kind: string,
  label: string,
  content?: string,
  anchor = anchorFor(e, kind),
) {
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
  const { from, to } = anchor;
  if (from === to || !e.state.doc.textBetween(from, to).trim()) return false;
  const mark = e.schema.marks[kind].create({ uid, label });
  const tr = e.state.tr.addMark(from, to, mark);
  if (!tr.docChanged) return false;
  e.view.dispatch(tr);
  return true;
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
  addKeyboardShortcuts() {
    return {
      'Ctrl-a': () => this.editor.commands.selectAll(),
      'Mod-a': () => this.editor.commands.selectAll(),
    };
  },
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
