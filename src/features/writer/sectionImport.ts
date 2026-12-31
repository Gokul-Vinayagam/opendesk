import { attribute, children, descendants, xmlDocument } from '../converter/xml';
import { plainText, type WriterNode } from './model';
// Mammoth omits empty paragraphs and may combine lists. Only restore boundaries
// when every visible paragraph matches, avoiding guesses based on text length.
export function sectionImport(source: string, body: WriterNode) {
  const doc = xmlDocument(source);
  const sections = descendants(doc, 'sectPr');
  if (sections.length <= 1) return body;
  const root = descendants(doc, 'body')[0];
  if (!root || sections.length > 200 || !body.content) return;
  const clean = (v: string) => v.trim().replace(/\s+/g, ' ').normalize();
  const list = body.content;
  const content: WriterNode[] = [];
  let index = 0,
    breaks = 0;
  for (const node of Array.from(root.children)) {
    if (node.localName === 'sectPr') continue;
    if (node.localName !== 'p') return;
    const text = clean(
      descendants(node, 't')
        .map((n) => n.textContent)
        .join(''),
    );
    const current = list[index];
    if (text || (current && current.type === 'paragraph' && !clean(plainText(current)))) {
      if (
        !current ||
        !['paragraph', 'heading'].includes(current.type) ||
        clean(plainText(current)) !== text
      )
        return;
      content.push(current);
      index++;
    }
    const props = children(node, 'pPr')[0];
    if (props && children(props, 'sectPr').length) {
      const next = sections[++breaks];
      if (!next) return;
      const mode = children(next, 'type')[0];
      if (mode && attribute(mode, 'val') !== 'nextPage') return;
      if (!index || index >= list.length || content.at(-1)?.type === 'sectionBreak') return;
      content.push({ type: 'sectionBreak' });
    }
  }
  if (index !== list.length || breaks !== sections.length - 1) return;
  return { ...body, content };
}
