import { detectRows } from './table';
import type { OcrPage } from './types';
export function continuous(
  pages: Pick<OcrPage, 'lines' | 'width' | 'number'>[],
  gap: number,
  cuts: number[],
  skipHeaders: boolean,
  trace: boolean,
) {
  const output: string[][] = [];
  let heading = '',
    cells = 0,
    chars = 0;
  for (const page of pages) {
    if (!page.lines?.length)
      throw Error('Recognize page ' + page.number + ' before combining tables.');
    if (cuts.length && !page.width) throw Error('Page width is unavailable for fixed boundaries.');
    const rows = detectRows(
      page.lines,
      gap,
      cuts.map((x) => (x * page.width!) / 100),
    );
    for (const [index, row] of rows.entries()) {
      const clean = row.map((v) => v.replace(/[\r\n\t]+/g, ' '));
      if (index === 0 && skipHeaders) {
        const key = JSON.stringify(clean.map((v) => v.trim().toLowerCase()));
        if (key === heading) continue;
        if (!heading) heading = key;
      }
      if (trace) clean.unshift(String(page.number));
      cells += clean.length;
      chars += clean.join('\t').length + 1;
      if (cells > 25000 || chars > 250001 || output.length >= 8000 || clean.length > 80)
        throw Error(
          'Reduce the selection to 8,000 rows, 80 columns, 25,000 cells and 250,000 characters.',
        );
      output.push(clean);
    }
  }
  return output.map((r) => r.join('\t')).join('\n');
}
