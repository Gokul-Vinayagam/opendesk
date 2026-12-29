import type { WriterDocument, WriterNode } from './model';
export const localImage = /^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=\s]+$/i;
export function validateDocument(doc: WriterDocument) {
  const fail = () => {
    throw new Error(
      'This Writer document contains unsupported or unsafe content. The original file is unchanged.',
    );
  };
  if (
    !doc.setup ||
    [doc.setup.first, doc.setup.even].some(
      (part) =>
        part !== undefined &&
        (!part ||
          typeof part.header !== 'string' ||
          typeof part.footer !== 'string' ||
          typeof part.numbers !== 'boolean'),
    ) ||
    !Number.isFinite(doc.setup.margin) ||
    doc.setup.margin < 10 ||
    doc.setup.margin > 40 ||
    typeof doc.setup.header !== 'string' ||
    typeof doc.setup.footer !== 'string'
  )
    fail();
  if (
    doc.attachments !== undefined &&
    (!Array.isArray(doc.attachments) ||
      doc.attachments.length > 20 ||
      doc.attachments.some((f) => !f || typeof f.name !== 'string' || typeof f.id !== 'string'))
  )
    fail();
  let count = 0;
  const visit = (node: WriterNode, depth: number) => {
    if (!node || typeof node.type !== 'string' || ++count > 100000 || depth > 60) fail();
    if (node.type === 'image' && !localImage.test(String(node.attrs?.src))) fail();
    for (const attrs of [node.attrs, ...(node.marks ?? []).map((m) => m.attrs)]) {
      if (!attrs) continue;
      for (const [key, value] of Object.entries(attrs)) {
        if (key === 'src' || key === 'text' || key === 'alt') continue;
        if (key === 'href') {
          if (!/^(https?:|mailto:|#)/i.test(String(value))) fail();
        } else if (typeof value === 'string' && /url\s*\(|expression\s*\(|javascript:/i.test(value))
          fail();
      }
    }
    if (node.content && !Array.isArray(node.content)) fail();
    node.content?.forEach((n) => visit(n, depth + 1));
  };
  visit(doc.body, 0);
}
