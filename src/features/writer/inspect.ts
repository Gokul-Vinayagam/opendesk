import type { Editor } from '@tiptap/core';
export function outline(editor: Editor) {
  const result: { text: string; level: number; pos: number }[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'heading')
      result.push({ text: node.textContent, level: Number(node.attrs.level), pos });
  });
  return result;
}
export function notes(editor: Editor) {
  const result: { end: boolean; number: number; text: string }[] = [];
  editor.state.doc.descendants((node) => {
    if (node.type.name === 'note')
      result.push({
        end: !!node.attrs.end,
        number: Number(node.attrs.number),
        text: String(node.attrs.text),
      });
  });
  return result;
}
export function matches(editor: Editor, query: string, caseSensitive = false) {
  const result: { from: number; to: number }[] = [];
  if (!query) return result;
  const needle = caseSensitive ? query : query.toLocaleLowerCase();
  editor.state.doc.descendants((node, pos) => {
    if (!node.isTextblock) return;
    const text = caseSensitive ? node.textContent : node.textContent.toLocaleLowerCase();
    let start = 0;
    while ((start = text.indexOf(needle, start)) >= 0) {
      let offset = 0;
      let from = pos + 1;
      let to = from;
      node.forEach((child, childOffset) => {
        const size = child.isText ? (child.text?.length ?? 0) : child.textContent.length;
        if (start >= offset && start < offset + size) from = pos + 1 + childOffset + start - offset;
        if (start + query.length > offset && start + query.length <= offset + size)
          to = pos + 1 + childOffset + start + query.length - offset;
        offset += size;
      });
      if (to > from) result.push({ from, to });
      start += needle.length;
    }
  });
  return result;
}
