import type { WorkBook } from 'xlsx';
import { rangeOf, type Book } from './model';
export function importNames(source: WorkBook, book: Book) {
  for (const n of source.Workbook?.Names ?? []) {
    if (
      n.Name.toLowerCase() === '_xlnm.print_titles' &&
      n.Sheet !== undefined &&
      book.sheets[n.Sheet] &&
      n.Ref.endsWith('!$1:$1')
    )
      book.sheets[n.Sheet].paper = { titles: true };
    const match = n.Ref.match(/^'?(.+?)'?!\$?([A-Z]+)\$?(\d+)(?::\$?([A-Z]+)\$?(\d+))?$/);
    if (!match) continue;
    const sheet = book.sheets.find((s) => s.name === match[1].replaceAll("''", "'"));
    if (n.Name.toLowerCase() === '_xlnm.print_area') {
      if (sheet) {
        const ref = match[2] + match[3] + (match[4] ? ':' + match[4] + match[5] : '');
        try {
          rangeOf(ref);
          sheet.printArea = ref;
        } catch {
          (book.importWarnings ??= []).push('Print area outside the worksheet limit.');
        }
      }
      continue;
    }
    if (n.Name.toLowerCase().startsWith('_xlnm.')) continue;
    if (sheet)
      book.names[n.Name.toUpperCase()] = {
        sheet: sheet.id,
        range: match[2] + match[3] + (match[4] ? ':' + match[4] + match[5] : ''),
      };
  }
}
