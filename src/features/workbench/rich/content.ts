import { flags, styleInsert } from './marks';
import { emptyEdit, type Draft } from '../draft';
import type { WriterNode, WriterMark } from '../../writer/model';
export type Run = { text: string; bits: number };
export type Line = Run[];
export type Passage = { text: string; bits: number[] };
export const yellow = '#fff09b';
export function lines({ text, bits }: Passage) {
  const out: Line[] = [[]];
  let index = 0;
  for (const c of text) {
    const b = bits[index++] ?? 0;
    const row = out[out.length - 1];
    if (c === '\n') {
      out.push([]);
      continue;
    }
    const last = row.at(-1);
    if (last && last.bits === b) last.text += c;
    else row.push({ text: c, bits: b });
  }
  return out;
}
export function passage(base: Draft): Passage {
  return { text: base.text, bits: base.keys.map((k) => base.styles.get(k) ?? 0) };
}
export const isHeading = (line: Line) =>
  line.length > 0 && line.every((r) => r.bits & flags.heading);
export function writerBody(rows: Line[]): WriterNode {
  if (rows.length > 5000) throw Error('Choose fewer than 5,001 paragraphs.');
  return {
    type: 'doc',
    content: rows.map((line) => {
      const content = line.map(({ text, bits }) => {
        const marks: WriterMark[] = [];
        for (const key of ['bold', 'italic', 'underline', 'strike'] as const)
          if (bits & flags[key]) marks.push({ type: key });
        if (bits & flags.highlight) marks.push({ type: 'highlight', attrs: { color: yellow } });
        return { type: 'text', text, ...(marks.length ? { marks } : {}) };
      });
      return isHeading(line)
        ? { type: 'heading', attrs: { level: 1 }, content }
        : { type: 'paragraph', content };
    }),
  };
}
export function readBody(body: WriterNode): Passage {
  const pieces: string[] = [],
    bits: number[] = [];
  function add(text: string, mask = 0) {
    pieces.push(text);
    for (const c of text) {
      if (bits.length >= 50001) throw Error('Share a smaller section, up to 50,000 characters.');
      bits.push(c === '\n' ? 0 : mask);
    }
  }
  function visit(node: WriterNode, mask = 0, inCell = false) {
    if (node.type === 'text') {
      for (const mark of node.marks ?? [])
        if (Object.hasOwn(flags, mark.type)) mask |= flags[mark.type as keyof typeof flags];
      add((node.text ?? '').replace(/\r\n?/g, '\n'), mask);
      return;
    }
    if (['hardBreak', 'pageBreak', 'sectionBreak'].includes(node.type)) {
      add(inCell ? ' ' : '\n');
      return;
    }
    if (node.type === 'heading') mask |= flags.heading;
    const row = node.type === 'tableRow';
    for (const [i, child] of (node.content ?? []).entries()) {
      if (i && row) add('\t');
      if (i && inCell && ['paragraph', 'heading'].includes(child.type)) add(' ');
      visit(child, mask, inCell || row);
    }
    if (!inCell && ['heading', 'paragraph', 'tableRow'].includes(node.type)) add('\n');
  }
  visit(body);
  const text = pieces.join('').replace(/\n$/, '');
  return { text, bits: bits.slice(0, Array.from(text).length) };
}
export function appendRich(base: Draft, value: Passage, author: string) {
  const gap = base.text ? '\n\n' : '';
  if (!value.text.trim() || Array.from(value.text).length !== value.bits.length)
    throw Error('Choose a readable passage.');
  const edit = {
    ...emptyEdit(base, author),
    after: base.keys.at(-1) ?? '',
    text: gap + value.text,
  };
  return styleInsert(edit, [...Array<number>(gap.length).fill(0), ...value.bits]);
}
export async function readSource(id: string, signal: AbortSignal) {
  const { getFile } = await import('../../../lib/storage');
  const f = await getFile(id);
  if (!f || f.size > 20000000) throw Error('Choose a document under 20 MB.');
  signal.throwIfAborted();
  if (/\.opendoc$/i.test(f.name)) {
    const { readWriter } = await import('../../writer/model');
    return readBody(readWriter(await f.blob.text()).body);
  }
  const { importWriter } = await import('../../writer/import');
  const { body } = await importWriter(new File([f.blob], f.name), signal);
  return readBody(body);
}
