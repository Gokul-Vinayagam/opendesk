import type { WriterNode } from '../model';
export function fillFields(node: WriterNode, values: Map<string, string>): WriterNode {
  if (node.type === 'text') {
    const text = (node.text ?? '').replace(/\{\{([^{}]+)\}\}/g, (_, key: string) => {
      if (!values.has(key.trim()))
        throw Error('Missing column ' + key + '. Check the column headings.');
      return values.get(key.trim())!;
    });
    return { ...node, text };
  }
  if (!node.content) return node;
  const content = node.content
    .map((n) => fillFields(n, values))
    .filter((n) => n.type !== 'text' || !!n.text);
  if (content.some((n) => n.text?.includes('{{') || n.text?.includes('}}')))
    throw Error('Check for a split or unresolved placeholder. Keep each field in one style.');
  return { ...node, content };
}
