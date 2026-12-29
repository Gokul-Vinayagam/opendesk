import { validateDocument } from './validate';
import { putFile, type StoredFile } from '../../lib/storage';
export const writerType = 'application/x-opendesk-writer+json';
export interface WriterMark {
  type: string;
  attrs?: Record<string, unknown>;
}
export interface WriterNode {
  type: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: WriterMark[];
  content?: WriterNode[];
}
export interface PageSetup {
  design?: import('./desk/layout').Design;
  size: 'A4' | 'Letter' | 'A5' | 'A3' | 'Legal' | 'B5' | 'Envelope DL';
  landscape: boolean;
  margin: number;
  header: string;
  footer: string;
  numbers: boolean;
  totalPages?: boolean;
  even?: { header: string; footer: string; numbers: boolean };
  first?: { header: string; footer: string; numbers: boolean };
}
export interface WriterDocument {
  attachments?: { id: string; name: string }[];
  version: 1;
  id: string;
  name: string;
  body: WriterNode;
  setup: PageSetup;
}
export const defaultSetup: PageSetup = {
  size: 'A4',
  landscape: false,
  margin: 20,
  header: '',
  footer: '',
  numbers: true,
};
export const dimensions = (setup: PageSetup): [number, number] => {
  const sizes: Record<PageSetup['size'], [number, number]> = {
    A4: [210, 297],
    Letter: [215.9, 279.4],
    A5: [148, 210],
    A3: [297, 420],
    Legal: [215.9, 355.6],
    B5: [176, 250],
    'Envelope DL': [220, 110],
  };
  const [w, h] = sizes[setup.size];
  return setup.landscape ? [h, w] : [w, h];
};
export const paragraph = (text = ''): WriterNode => ({
  type: 'paragraph',
  content: text ? [{ type: 'text', text }] : [],
});
export const blankBody = (): WriterNode => ({ type: 'doc', content: [paragraph()] });
export const attr = (node: WriterNode, key: string, fallback = '') =>
  typeof node.attrs?.[key] === 'string' ? (node.attrs[key] as string) : fallback;
export function plainText(node: WriterNode): string {
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'hardBreak') return '\n';
  if (node.type === 'image') return attr(node, 'alt');
  if (node.type === 'note') return '[' + attr(node, 'text') + ']';
  const text = (node.content ?? []).map(plainText).join('');
  return (
    text +
    (['paragraph', 'heading', 'tableRow', 'pageBreak', 'sectionBreak'].includes(node.type)
      ? '\n'
      : '')
  );
}
export async function saveWriter(doc: WriterDocument, previous?: StoredFile): Promise<StoredFile> {
  const blob = new Blob([JSON.stringify(doc)], { type: writerType });
  const file: StoredFile = {
    id: doc.id,
    name: doc.name + '.opendoc',
    blob,
    size: blob.size,
    type: writerType,
    revision: crypto.randomUUID(),
    starred: previous?.starred ?? false,
    updatedAt: Date.now(),
  };
  await putFile(file, previous);
  return file;
}
export async function newWriter(
  name = 'Untitled document',
  body = blankBody(),
  setup = defaultSetup,
) {
  const doc: WriterDocument = {
    version: 1,
    id: crypto.randomUUID(),
    name,
    body,
    setup: { ...setup },
  };
  await saveWriter(doc);
  return doc;
}
export function readWriter(text: string): WriterDocument {
  const value = JSON.parse(text) as WriterDocument;
  if (
    value.version !== 1 ||
    typeof value.name !== 'string' ||
    value.body?.type !== 'doc' ||
    !value.setup ||
    (value.setup.totalPages !== undefined && typeof value.setup.totalPages !== 'boolean') ||
    !['A4', 'Letter', 'A5', 'A3', 'Legal', 'B5', 'Envelope DL'].includes(value.setup.size)
  )
    throw new Error('This Writer document is damaged or uses an unsupported version.');
  validateDocument(value);
  return value;
}
