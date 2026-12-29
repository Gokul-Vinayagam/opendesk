import type { WriterNode } from '../model';
import { replaceGroup } from '../../slides/phrase';
function replace(nodes: WriterNode[], values: Map<string, string>) {
  const runs = nodes.map((n, index) => ({ index, text: n.text ?? '', name: '' }));
  const source = runs.map((r) => r.text).join('');
  if (!source.includes('{{') && !source.includes('}}')) return nodes;
  const pattern = /\{\{([^{}]+)\}\}/g;
  if (/\{\{|\}\}/.test(source.replace(pattern, '')))
    throw Error('Check for an incomplete merge field or a line break within a field.');
  const edits = new Map<number, string>();
  replaceGroup(
    runs,
    edits,
    pattern,
    (match) => {
      const key = match[1].trim();
      if (!values.has(key)) throw Error('Missing column ' + key + '. Check the column headings.');
      return values.get(key)!;
    },
    () => {},
  );
  return nodes
    .map((n, i) => (edits.has(i) ? { ...n, text: edits.get(i)! } : n))
    .filter((n) => n.text);
}
export function fillFields(node: WriterNode, values: Map<string, string>): WriterNode {
  if (node.type === 'text') return replace([node], values)[0] ?? { ...node, text: '' };
  if (!node.content) return node;
  const content: WriterNode[] = [];
  let inline: WriterNode[] = [];
  function flush() {
    if (!inline.length) return;
    for (const n of replace(inline, values)) content.push(n);
    inline = [];
  }
  for (const child of node.content) {
    if (child.type === 'text') inline.push(child);
    else {
      flush();
      content.push(fillFields(child, values));
    }
  }
  flush();
  return { ...node, content };
}
export function mergeLine(text: string, values: Map<string, string>) {
  return fillFields({ type: 'text', text }, values).text ?? '';
}
