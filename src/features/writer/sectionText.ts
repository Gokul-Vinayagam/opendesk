import { AlignmentType, Header, Footer, Paragraph, TextRun, PageNumber } from 'docx';
import type { PageSetup } from './model';
export function runningParts(setup: PageSetup, initial: boolean) {
  const first = initial ? setup.first : undefined;
  const header = (text: string) => new Header({ children: [new Paragraph(text)] });
  const footer = ({ footer, numbers }: Pick<PageSetup, 'footer' | 'numbers'>) =>
    new Footer({
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new TextRun(footer),
            ...(numbers
              ? [
                  new TextRun({
                    children: [
                      '  ',
                      PageNumber.CURRENT,
                      ...(setup.totalPages ? [' / ', PageNumber.TOTAL_PAGES] : []),
                    ],
                  }),
                ]
              : []),
          ],
        }),
      ],
    });
  return {
    headers: { default: header(setup.header), first: first ? header(first.header) : undefined },
    footers: { default: footer(setup), first: first ? footer(first) : undefined },
  };
}
