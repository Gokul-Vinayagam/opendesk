import { attribute, children, descendants, xmlDocument } from '../converter/xml';
import type { WriterNode, WriterMark } from './model';

function prop(parent: Element | undefined, name: string, key = 'val') {
  const child = parent && children(parent, name)[0];
  return child ? attribute(child, key) : '';
}
function color(raw: string) {
  return /^[a-f\d]{6}$/i.test(raw) ? '#' + raw : undefined;
}
function shading(node?: Element) {
  const pattern = prop(node, 'shd');
  if (!pattern || pattern === 'clear') return color(prop(node, 'shd', 'fill'));
}
function paragraphProperties(p: Element, original: WriterNode) {
  const pr = children(p, 'pPr')[0];
  if (!pr) return original.attrs;
  const attrs = { ...original.attrs };
  const align = prop(pr, 'jc');
  if (['left', 'right', 'center', 'both'].includes(align))
    attrs.textAlign = align === 'both' ? 'justify' : align;
  const line = Number(prop(pr, 'spacing', 'line')),
    rule = prop(pr, 'spacing', 'lineRule');
  if ((!rule || rule === 'auto') && line >= 120 && line <= 960)
    attrs.lineHeight = String(line / 240);
  const left = prop(pr, 'ind', 'left');
  if (
    /^\d+$/.test(left) &&
    Number(left) <= 3600 &&
    !prop(pr, 'ind', 'hanging') &&
    !prop(pr, 'ind', 'firstLine') &&
    !children(pr, 'numPr').length
  )
    attrs.indent = Number(left) / 360;
  const shade = shading(pr);
  if (shade) attrs.shade = shade;
  return attrs;
}
const highlights = new Map(
  Object.entries({
    yellow: '#FFFF00',
    cyan: '#00FFFF',
    green: '#00FF00',
    magenta: '#FF00FF',
    red: '#FF0000',
    blue: '#0000FF',
    darkBlue: '#000080',
    darkCyan: '#008080',
    darkGreen: '#008000',
    darkMagenta: '#800080',
    darkRed: '#800000',
    darkYellow: '#808000',
    darkGray: '#808080',
    lightGray: '#C0C0C0',
    black: '#000000',
    white: '#FFFFFF',
  }),
);
function decorate(pr: Element | undefined, existing: WriterMark[] = []) {
  if (!pr) return existing;
  const marks = new Map(existing.map((m) => [m.type, m]));
  const attrs = { ...marks.get('textStyle')?.attrs };
  const face = prop(pr, 'rFonts', 'ascii') || prop(pr, 'rFonts', 'hAnsi');
  if (/^[\p{L}\p{M}\d][\p{L}\p{M}\d ._-]{0,63}$/u.test(face)) attrs.fontFamily = face;
  const size = Number(prop(pr, 'sz'));
  if (Number.isInteger(size) && size >= 2 && size <= 800) attrs.fontSize = size / 2 + 'pt';
  const ink = color(prop(pr, 'color'));
  if (ink) attrs.color = ink;
  if (Object.keys(attrs).length) marks.set('textStyle', { type: 'textStyle', attrs });
  const bg = highlights.get(prop(pr, 'highlight')) ?? shading(pr);
  if (bg) marks.set('highlight', { type: 'highlight', attrs: { color: bg } });
  for (const [key, type] of [
    ['u', 'underline'],
    ['strike', 'strike'],
    ['b', 'bold'],
    ['i', 'italic'],
  ]) {
    if (children(pr, key).length && !['none', 'false', 'off', '0'].includes(prop(pr, key)))
      marks.set(type, { type });
  }
  return [...marks.values()];
}

function runs(p: Element) {
  return descendants(p, 'r')
    .map((r) => ({
      text: children(r, 't')
        .map((t) => t.textContent)
        .join(''),
      pr: children(r, 'rPr')[0],
    }))
    .filter((r) => r.text);
}
// Split on the union of the Word and sanitized editor boundaries. Only copy
// typed formatting. Text, links and other content always come from the editor.
function format(p: Element, node: WriterNode, source: ReturnType<typeof runs>) {
  const content: WriterNode[] = [];
  let index = 0,
    offset = 0;
  for (const part of node.content ?? []) {
    const text = part.text ?? '';
    for (let start = 0; start < text.length;) {
      const run = source[index];
      const length = Math.min(run.text.length - offset, text.length - start);
      const marks = decorate(run.pr, part.marks);
      content.push({ ...part, text: text.slice(start, start + length), marks });
      start += length;
      offset += length;
      if (offset === run.text.length) {
        offset = 0;
        index++;
      }
    }
  }
  return { ...node, attrs: paragraphProperties(p, node), content };
}
export function directFormatting(source: string, body: WriterNode) {
  const root = descendants(xmlDocument(source), 'body')[0];
  if (!root || descendants(root, 'del').length || descendants(root, 'txbxContent').length)
    return body;
  const paragraphs = descendants(root, 'p')
    .map((p) => {
      const spans = runs(p);
      return { p, spans, text: spans.map((s) => s.text).join('') };
    })
    .filter((p) => p.text);
  if (!paragraphs.length || paragraphs.length > 10000) return body;
  const targets: WriterNode[] = [];
  const cells: WriterNode[] = [];
  const inCell = new Map<WriterNode, WriterNode>();
  function collect(n: WriterNode, parentCell?: WriterNode) {
    if (n.type === 'tableHeader' || n.type === 'tableCell') {
      cells.push(n);
      parentCell = n;
    }
    if (n.type === 'paragraph' || n.type === 'heading') {
      if (n.content?.some((t) => t.type === 'text' && t.text)) {
        targets.push(n);
        if (parentCell) inCell.set(n, parentCell);
      }
    } else n.content?.forEach((child) => collect(child, parentCell));
  }
  collect(body);
  if (targets.length !== paragraphs.length) return body;
  const mapped = new Map<WriterNode, WriterNode>();
  const sourceCells = descendants(root, 'tc');
  const pairs = new Map(sourceCells.map((cell, i) => [cell, cells[i]]));
  let aligned = sourceCells.length === cells.length;
  for (const [i, target] of targets.entries()) {
    const { p, spans, text } = paragraphs[i];
    if (
      target.content?.some((t) => t.type !== 'text') ||
      target.content?.map((t) => t.text).join('') !== text
    )
      return body;
    if (aligned) {
      let ancestor = p.parentElement;
      while (ancestor && ancestor.localName !== 'tc') ancestor = ancestor.parentElement;
      if ((ancestor ? pairs.get(ancestor) : undefined) !== inCell.get(target)) aligned = false;
    }
    mapped.set(target, format(p, target, spans));
  }
  const fills = new Map<WriterNode, string>();
  if (aligned) {
    for (const [source, target] of pairs) {
      const fill = shading(children(source, 'tcPr')[0]);
      if (fill) fills.set(target, fill);
    }
  }
  const rebuild = (node: WriterNode): WriterNode => {
    const formatted = mapped.get(node);
    if (formatted) return formatted;
    if (!node.content) return node;
    const next = { ...node, content: node.content.map(rebuild) };
    const fill = fills.get(node);
    if (fill) next.attrs = { ...node.attrs, backgroundColor: fill };
    return next;
  };
  return rebuild(body);
}
