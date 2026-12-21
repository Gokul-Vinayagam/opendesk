import type { WordReview } from './desk/wordReview';
import {
  Paragraph,
  Table,
  TableCell,
  TableRow,
  ImageRun,
  WidthType,
  AlignmentType,
  HeadingLevel,
  BorderStyle,
  PageBreak,
  type IParagraphOptions,
} from 'docx';
import { attr, plainText, type WriterNode } from './model';
import { runs } from './docxRuns';
const alignments = {
  left: AlignmentType.LEFT,
  center: AlignmentType.CENTER,
  right: AlignmentType.RIGHT,
  justify: AlignmentType.JUSTIFIED,
};
const levels = [
  HeadingLevel.HEADING_1,
  HeadingLevel.HEADING_2,
  HeadingLevel.HEADING_3,
  HeadingLevel.HEADING_4,
  HeadingLevel.HEADING_5,
  HeadingLevel.HEADING_6,
];
export async function rasterImage(
  node: WriterNode,
): Promise<{ data: Uint8Array; width: number; height: number }> {
  const canvas = new OffscreenCanvas(
    Math.max(1, Math.round(Number(node.attrs?.width) || 160)),
    Math.max(1, Math.round(Number(node.attrs?.height) || 80)),
  );
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image export is unavailable.');
  if (node.type === 'shape') {
    ctx.fillStyle = attr(node, 'color', '#315da8');
    if (attr(node, 'kind') === 'ellipse') {
      ctx.beginPath();
      ctx.ellipse(
        canvas.width / 2,
        canvas.height / 2,
        canvas.width / 2,
        canvas.height / 2,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    } else ctx.fillRect(0, 0, canvas.width, canvas.height);
  } else {
    const source = await (await fetch(attr(node, 'src'))).blob();
    const image = await createImageBitmap(source);
    canvas.width = Math.max(1, Math.round(Number(node.attrs?.width) || Math.min(image.width, 600)));
    canvas.height = Math.max(
      1,
      Math.round(Number(node.attrs?.height) || (canvas.width * image.height) / image.width),
    );
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
  }
  return {
    data: new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer()),
    width: canvas.width,
    height: canvas.height,
  };
}
export async function blocks(
  nodes: WriterNode[],
  list?: { ordered: boolean; level: number },
  review?: WordReview,
): Promise<(Paragraph | Table)[]> {
  const output: (Paragraph | Table)[] = [];
  for (const node of nodes) {
    if (node.type === 'table') {
      const rows: TableRow[] = [];
      for (const row of node.content ?? []) {
        const cells: TableCell[] = [];
        for (const cell of row.content ?? []) {
          cells.push(
            new TableCell({
              children: await blocks(cell.content ?? [], undefined, review),
              columnSpan: Number(cell.attrs?.colspan) || 1,
              rowSpan: Number(cell.attrs?.rowspan) || 1,
              shading: attr(cell, 'backgroundColor')
                ? { fill: attr(cell, 'backgroundColor').replace('#', '') }
                : undefined,
            }),
          );
        }
        rows.push(
          new TableRow({
            children: cells,
            tableHeader: row.content?.every((c) => c.type === 'tableHeader'),
          }),
        );
      }
      output.push(new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } }));
      continue;
    }
    if (node.type === 'image' || node.type === 'shape') {
      const image = await rasterImage(node);
      output.push(
        new Paragraph({
          children: [
            new ImageRun({
              type: 'png',
              data: image.data,
              transformation: { width: image.width, height: image.height },
              altText: {
                name: attr(node, 'alt', node.type),
                description: attr(node, 'alt', node.type),
                title: attr(node, 'alt', node.type),
              },
            }),
          ],
          alignment:
            alignments[attr(node, 'align') as keyof typeof alignments] ?? AlignmentType.LEFT,
        }),
      );
      continue;
    }
    if (node.type === 'bulletList' || node.type === 'orderedList') {
      for (const item of node.content ?? [])
        output.push(
          ...(await blocks(
            item.content ?? [],
            {
              ordered: node.type === 'orderedList',
              level: Math.min(8, (list?.level ?? -1) + 1),
            },
            review,
          )),
        );
      continue;
    }
    if (node.type === 'pageBreak') {
      output.push(new Paragraph({ children: [new PageBreak()] }));
      continue;
    }
    if (node.type === 'textBox') {
      output.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              children: [
                new TableCell({ children: await blocks(node.content ?? [], undefined, review) }),
              ],
            }),
          ],
        }),
      );
      continue;
    }
    if (node.type === 'contents') {
      output.push(
        new Paragraph({ text: attr(node, 'kind', 'Contents'), heading: HeadingLevel.HEADING_2 }),
        ...((node.attrs?.entries as string[]) ?? []).map((text) => new Paragraph(text)),
      );
      continue;
    }
    if (node.type === 'blockquote') {
      output.push(...(await blocks(node.content ?? [], undefined, review)));
      continue;
    }
    const options: IParagraphOptions = {
      children: runs(node.content ?? [], review),
      shading: /^#[0-9a-f]{6}$/i.test(attr(node, 'shade'))
        ? { fill: attr(node, 'shade').slice(1) }
        : undefined,
      heading: node.type === 'heading' ? levels[(Number(node.attrs?.level) || 1) - 1] : undefined,
      alignment: alignments[attr(node, 'textAlign') as keyof typeof alignments],
      indent: { left: (Number(node.attrs?.indent) || 0) * 360 },
      spacing: { line: Math.round((Number(node.attrs?.lineHeight) || 1.5) * 240), after: 120 },
      bullet: list && !list.ordered ? { level: list.level } : undefined,
      numbering: list?.ordered ? { reference: 'ordered', level: list.level } : undefined,
      border:
        node.type === 'horizontalRule'
          ? { bottom: { style: BorderStyle.SINGLE, size: 6, color: '999999' } }
          : undefined,
    };
    output.push(
      node.type === 'codeBlock'
        ? new Paragraph({ text: plainText(node), style: 'Code' })
        : new Paragraph(options),
    );
  }
  return output.length ? output : [new Paragraph('')];
}
