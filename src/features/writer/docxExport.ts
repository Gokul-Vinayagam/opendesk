import { wordReview, type ReviewExport } from './desk/wordReview';
import {
  BorderStyle,
  Document,
  Packer,
  Header,
  Footer,
  Paragraph,
  TextRun,
  PageNumber,
  AlignmentType,
  LevelFormat,
  SectionType,
} from 'docx';
import { paperDesign } from './desk/layout';
import { blocks } from './docxBlocks';
import { dimensions, type WriterDocument, type WriterNode } from './model';
export async function docxExport(doc: WriterDocument, options: ReviewExport = {}): Promise<Blob> {
  const [width, height] = dimensions(doc.setup);
  const d = paperDesign(doc.setup);
  const ends: Record<string, { children: Paragraph[] }> = {};
  const noteMap: Record<string, { children: Paragraph[] }> = {};
  const visit = (node: WriterNode) => {
    if (node.type === 'note')
      (node.attrs?.end ? ends : noteMap)[String(node.attrs?.number)] = {
        children: [new Paragraph(String(node.attrs?.text ?? ''))],
      };
    node.content?.forEach(visit);
  };
  visit(doc.body);
  const groups: WriterNode[][] = [[]];
  for (const node of doc.body.content ?? []) {
    if (node.type === 'sectionBreak') groups.push([]);
    else groups[groups.length - 1].push(node);
  }
  const review = wordReview(doc.body, options);
  const border = { style: BorderStyle.SINGLE, size: 8, color: d.accent.slice(1) };
  const sections = [];
  for (const group of groups)
    sections.push({
      children: await blocks(group, undefined, review),
      headers: { default: new Header({ children: [new Paragraph(doc.setup.header)] }) },
      footers: {
        default: new Footer({
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new TextRun(doc.setup.footer),
                ...(doc.setup.numbers
                  ? [
                      new TextRun({
                        children: [
                          '  ',
                          PageNumber.CURRENT,
                          ...(doc.setup.totalPages ? [' / ', PageNumber.TOTAL_PAGES] : []),
                        ],
                      }),
                    ]
                  : []),
              ],
            }),
          ],
        }),
      },
      properties: {
        type: SectionType.NEXT_PAGE,
        column: { count: d.columns, space: 454 },
        lineNumbers: d.lines ? { countBy: 1 } : undefined,
        page: {
          pageNumbers: sections.length === 0 ? { start: d.start } : undefined,
          borders: d.border
            ? {
                pageBorderTop: border,
                pageBorderBottom: border,
                pageBorderLeft: border,
                pageBorderRight: border,
              }
            : undefined,
          size: {
            width: Math.round((width * 1440) / 25.4),
            height: Math.round((height * 1440) / 25.4),
          },
          margin: {
            top: Math.round((d.top * 1440) / 25.4),
            bottom: Math.round((d.bottom * 1440) / 25.4),
            left: Math.round((d.left * 1440) / 25.4),
            right: Math.round((d.right * 1440) / 25.4),
          },
        },
      },
    });
  return Packer.toBlob(
    new Document({
      title: doc.name,
      creator: 'OpenDesk',
      sections,
      protection: options.protection,
      comments: review.comments.length ? { children: review.comments } : undefined,
      footnotes: noteMap,
      endnotes: ends,
      background: { color: d.background.slice(1) },
      styles: { default: { document: { run: { font: 'DM Sans', size: 22 } } } },
      numbering: {
        config: [
          {
            reference: 'ordered',
            levels: Array.from({ length: 9 }, (_, level) => ({
              level,
              format: LevelFormat.DECIMAL,
              text: `%${level + 1}.`,
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: (level + 1) * 360, hanging: 180 } } },
            })),
          },
        ],
      },
    }),
  );
}
