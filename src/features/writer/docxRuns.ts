import type { WordReview } from './desk/wordReview';
import {
  TextRun,
  ExternalHyperlink,
  EndnoteReferenceRun,
  FootnoteReferenceRun,
  type ParagraphChild,
} from 'docx';
import { attr, type WriterNode } from './model';
export function runs(nodes: WriterNode[], review?: WordReview): ParagraphChild[] {
  return nodes.flatMap((node): ParagraphChild[] => {
    if (node.type === 'hardBreak') return [new TextRun({ break: 1 })];
    if (node.type === 'note')
      return [
        node.attrs?.end
          ? new EndnoteReferenceRun(Number(node.attrs.number) || 1)
          : new FootnoteReferenceRun(Number(node.attrs?.number) || 1),
      ];
    if (node.type !== 'text') return runs(node.content ?? [], review);
    const marks = node.marks ?? [];
    const has = (type: string) => marks.some((m) => m.type === type);
    const style = marks.find((m) => m.type === 'textStyle')?.attrs ?? {};
    const highlight = marks.find((m) => m.type === 'highlight')?.attrs?.color;
    const color = (value: unknown) =>
      typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.slice(1) : undefined;
    const size =
      typeof style.fontSize === 'string'
        ? parseFloat(style.fontSize) * (style.fontSize.endsWith('px') ? 1.5 : 2)
        : undefined;
    const run = new TextRun({
      text: node.text ?? '',
      bold: has('bold'),
      italics: has('italic'),
      underline: has('underline') ? {} : undefined,
      strike: has('strike'),
      superScript: has('superscript'),
      subScript: has('subscript'),
      color: color(style.color),
      font: typeof style.fontFamily === 'string' ? style.fontFamily : undefined,
      size: Number.isFinite(size) ? size : undefined,
      shading: color(highlight) ? { fill: color(highlight) } : undefined,
    });
    const link = marks.find((m) => m.type === 'link');
    const href = link ? attr({ type: 'link', attrs: link.attrs }, 'href') : '';
    const child = /^(https?:|mailto:)/i.test(href)
      ? new ExternalHyperlink({ children: [run], link: href })
      : run;
    return review ? review.decorate(node, child) : [child];
  });
}
