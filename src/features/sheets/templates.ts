import { blankBook, address, type Book } from './model';
import { templates } from './gallery';
export { templates };
export function templateBook(name: string): Book {
  const book = blankBook(name),
    sheet = book.sheets[0];
  (templates[name] ?? []).forEach((row, r) =>
    row.forEach((v, c) => {
      sheet.cells[address(r, c)] = {
        input: String(v),
        style: r === 0 ? { bold: true, background: '#dceee4' } : undefined,
      };
    }),
  );
  sheet.freeze = 1;
  return book;
}
