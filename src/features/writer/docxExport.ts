import {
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
import { blocks } from './docxBlocks';
import { dimensions, type WriterDocument, type WriterNode } from './model';
export async function docxExport(doc: WriterDocument): Promise<Blob> {
  const [width, height] = dimensions(doc.setup);
  const noteMap: Record<string, { children: Paragraph[] }> = {};
  const visit = (node: WriterNode) => {
    if (node.type === 'note')
      noteMap[String(node.attrs?.number)] = {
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
  const sections = [];
  for (const group of groups)
    sections.push({
      children: await blocks(group),
      headers: { default: new Header({ children: [new Paragraph(doc.setup.header)] }) },
      footers: {
        default: new Footer({
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new TextRun(doc.setup.footer),
                ...(doc.setup.numbers
                  ? [new TextRun({ children: ['  ', PageNumber.CURRENT] })]
                  : []),
              ],
            }),
          ],
        }),
      },
      properties: {
        type: SectionType.NEXT_PAGE,
        page: {
          size: {
            width: Math.round((width * 1440) / 25.4),
            height: Math.round((height * 1440) / 25.4),
          },
          margin: {
            top: Math.round((doc.setup.margin * 1440) / 25.4),
            bottom: Math.round((doc.setup.margin * 1440) / 25.4),
            left: Math.round((doc.setup.margin * 1440) / 25.4),
            right: Math.round((doc.setup.margin * 1440) / 25.4),
          },
        },
      },
    });
  return Packer.toBlob(
    new Document({
      title: doc.name,
      creator: 'OpenDesk',
      sections,
      footnotes: noteMap,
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
