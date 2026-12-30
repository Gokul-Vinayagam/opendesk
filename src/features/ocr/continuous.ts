import { detectRows } from './table';
import type { OcrPage } from './types';
export function continuous(
  pages: Pick<OcrPage, 'lines' | 'width' | 'number'>[],
  gap: number,
  cuts: number[],
  skipHeaders: boolean,
  trace: boolean,
  repeated = 1,
) {
  if (!Number.isInteger(repeated) || repeated < 1 || repeated > 5)
    throw Error('Choose 1–5 repeated header rows.');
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
    const key = JSON.stringify(
      rows
        .slice(0, repeated)
        .map((row) => row.map((v) => v.trim().replace(/\s+/g, ' ').normalize().toLowerCase())),
    );
    const skip = skipHeaders && rows.length >= repeated && key === heading;
    if (!heading) heading = key;
    for (const row of rows.slice(skip ? repeated : 0)) {
      const clean = row.map((v) => v.replace(/[\r\n\t]+/g, ' '));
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
