import { degrees, PDFDocument, PDFName } from 'pdf-lib';
export interface PageRef {
  index: number;
  rotation: number;
}
export type SplitMode =
  | { kind: 'at'; at: number }
  | { kind: 'every'; size: number }
  | { kind: 'ranges'; ranges: string }
  | { kind: 'extract'; pages: number[] };
export type Operation =
  | { kind: 'arrange'; pages: PageRef[] }
  | { kind: 'merge'; extras: ArrayBuffer[] }
  | { kind: 'split'; mode: SplitMode };

export function splitGroups(count: number, mode: SplitMode): number[][] {
  const all = Array.from({ length: count }, (_, index) => index);
  if (mode.kind === 'at') {
    if (mode.at < 1 || mode.at >= count) throw new Error('Choose a page before the final page.');
    return [all.slice(0, mode.at), all.slice(mode.at)];
  }
  if (mode.kind === 'every') {
    if (!Number.isInteger(mode.size) || mode.size < 1)
      throw new Error('Enter a positive number of pages.');
    return Array.from({ length: Math.ceil(count / mode.size) }, (_, index) =>
      all.slice(index * mode.size, (index + 1) * mode.size),
    );
  }
  if (mode.kind === 'extract') {
    const unique = [...new Set(mode.pages)].sort((a, b) => a - b);
    if (!unique.length || unique.some((index) => index < 0 || index >= count))
      throw new Error('Select valid pages to extract.');
    return [unique];
  }
  const segments = mode.ranges.split(',').map((part) => part.trim());
  if (!segments.length || segments.some((part) => !/^\d+(?:-\d+)?$/.test(part)))
    throw new Error('Use ranges like 1-3,5,8-10.');
  return segments.map((part) => {
    const [from, to = from] = part.split('-').map(Number);
    if (from < 1 || to > count || from > to) throw new Error(`Range ${part} is outside this PDF.`);
    return all.slice(from - 1, to);
  });
}

export async function transformPdf(
  input: ArrayBuffer,
  operation: Operation,
): Promise<Uint8Array[]> {
  const source = await PDFDocument.load(input);
  const hasForm = (doc: PDFDocument) => {
    const form = doc.catalog.getAcroForm();
    return form && (form.dict.has(PDFName.of('XFA')) || form.getFields().length > 0);
  };
  const guardForm = (doc: PDFDocument) => {
    if (hasForm(doc))
      throw Error(
        'This PDF contains form data. Use a flattened image copy before merging, splitting or removing pages.',
      );
  };
  if (
    operation.kind === 'arrange' &&
    operation.pages.length === source.getPageCount() &&
    operation.pages.every((p, i) => p.index === i)
  ) {
    if (operation.pages.every((p) => !p.rotation)) return [new Uint8Array(input)];
    operation.pages.forEach(({ index, rotation }) => {
      const page = source.getPage(index);
      page.setRotation(degrees((page.getRotation().angle + rotation) % 360));
    });
    return [await source.save({ updateFieldAppearances: false })];
  }
  guardForm(source);
  const make = async (indices: number[], rotations?: number[]) => {
    const output = await PDFDocument.create();
    const copies = await output.copyPages(source, indices);
    copies.forEach((page, index) => {
      if (rotations) page.setRotation(degrees((page.getRotation().angle + rotations[index]) % 360));
      output.addPage(page);
    });
    return output.save();
  };
  if (operation.kind === 'merge') {
    for (const extra of operation.extras) {
      const document = await PDFDocument.load(extra);
      guardForm(document);
      const copies = await source.copyPages(document, document.getPageIndices());
      copies.forEach((page) => source.addPage(page));
    }
    return [await source.save()];
  }
  if (operation.kind === 'split')
    return Promise.all(
      splitGroups(source.getPageCount(), operation.mode).map((indices) => make(indices)),
    );
  if (!operation.pages.length) throw new Error('A PDF needs at least one page.');
  return [
    await make(
      operation.pages.map((page) => page.index),
      operation.pages.map((page) => page.rotation),
    ),
  ];
}
