import {
  CommentRangeStart,
  CommentRangeEnd,
  CommentReference,
  Paragraph,
  Bookmark,
  InternalHyperlink,
  type ParagraphChild,
  type ICommentOptions,
  type IDocumentProtectionOptions,
} from 'docx';
import type { WriterNode } from '../model';
export type ReviewExport = { protection?: IDocumentProtectionOptions; includeComments?: boolean };
export function wordReview(root: WriterNode, options: ReviewExport = {}) {
  const comments: ICommentOptions[] = [];
  const seen = new Map<string, { first: WriterNode; last: WriterNode; id: number }>();
  const names = new Map<string, { name: string; start: WriterNode }>();
  function visit(n: WriterNode) {
    if (n.type === 'text') {
      for (const mark of n.marks ?? []) {
        const key = String(mark.attrs?.uid ?? '');
        if (!key) continue;
        if (mark.type === 'bookmark' && !names.has(key))
          names.set(key, { name: 'OD_' + key.replace(/[^a-zA-Z0-9]/g, '').slice(0, 32), start: n });
        if (mark.type !== 'comment' || !options.includeComments) continue;
        const prev = seen.get(key);
        if (prev) {
          prev.last = n;
          continue;
        }
        const id = comments.length;
        comments.push({
          id,
          author: 'OpenDesk',
          initials: 'OD',
          children: [new Paragraph(String(mark.attrs?.label ?? ''))],
        });
        seen.set(key, { id, first: n, last: n });
      }
    }
    n.content?.forEach(visit);
  }
  visit(root);
  function decorate(n: WriterNode, child: ParagraphChild) {
    const before: ParagraphChild[] = [],
      after: ParagraphChild[] = [];
    for (const m of n.marks ?? []) {
      const key = String(m.attrs?.uid);
      const c = seen.get(key);
      if (c && m.type === 'comment') {
        if (n === c.first) before.push(new CommentRangeStart(c.id));
        if (n === c.last) after.unshift(new CommentRangeEnd(c.id), new CommentReference(c.id));
      }
      const link = names.get(key);
      if (link && m.type === 'bookmark' && n === link.start)
        child = new Bookmark({ id: link.name, children: [child] });
      if (link && m.type === 'reference')
        child = new InternalHyperlink({ anchor: link.name, children: [child] });
    }
    return [...before, child, ...after];
  }
  return { comments, decorate };
}
export type WordReview = ReturnType<typeof wordReview>;
