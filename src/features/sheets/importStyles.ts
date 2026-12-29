import { extraFormat, fontName, importLayout } from './desk/excel';
import { readColors, readRules } from './xlsxRules';
import type * as XLSX from 'xlsx';
import { strFromU8 } from 'fflate';
import { unpack } from '../converter/archive';
import type { Book } from './model';
interface Styles {
  Fonts?: {
    strike?: boolean;
    name?: string;
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
    sz?: number;
    color?: { rgb?: string };
  }[];
  Fills?: { fgColor?: { rgb?: string } }[];
  CellXf?: {
    fontId?: number;
    fillId?: number;
    borderId?: number;
    alignment?: { horizontal?: string; wrapText?: boolean };
  }[];
}
const attr = (tag: string, name: string) =>
  tag.match(new RegExp('\\b' + name + '=["\x27]([^"\x27]*)["\x27]'))?.[1];
export function importStyles(book: Book, source: XLSX.WorkBook, data: ArrayBuffer) {
  const styles = (source as XLSX.WorkBook & { Styles?: Styles }).Styles;

  const entries = unpack(data, 4000, 100_000_000);
  const colors = readColors(strFromU8(entries['xl/styles.xml'] ?? new Uint8Array()));
  const formats = extraFormat(strFromU8(entries['xl/styles.xml'] ?? new Uint8Array()));
  book.structureLocked = /<workbookProtection\b[^>]*lockStructure="(1|true)"/.test(
    strFromU8(entries['xl/workbook.xml'] ?? new Uint8Array()),
  );
  const relationships = new Map<string, string>();
  for (const m of strFromU8(entries['xl/_rels/workbook.xml.rels'] ?? new Uint8Array()).matchAll(
    /<Relationship\b[^>]*>/g,
  )) {
    const id = attr(m[0], 'Id'),
      target = attr(m[0], 'Target');
    if (id && target)
      relationships.set(
        id,
        target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, ''),
      );
  }
  const paths = [
    ...strFromU8(entries['xl/workbook.xml'] ?? new Uint8Array()).matchAll(/<sheet\b[^>]*>/g),
  ].map((m) => relationships.get(attr(m[0], 'r:id') ?? ''));
  // SheetJS provides decoded styles; the cell XML retains each style's index.
  book.sheets.forEach((sheet, i) => {
    const bytes = entries[paths[i] ?? `xl/worksheets/sheet${i + 1}.xml`];
    if (!bytes) return;
    const xml = strFromU8(bytes);
    importLayout(xml, sheet);
    readRules(xml, sheet, colors, book);
    if (styles)
      for (const match of xml.matchAll(/<(?:\w+:)?c\b[^>]*>/g)) {
        const ref = attr(match[0], 'r'),
          index = Number(attr(match[0], 's'));
        if (!ref || !sheet.cells[ref] || !Number.isInteger(index)) continue;
        const xf = styles.CellXf?.[index];
        if (!xf) continue;
        const font = styles.Fonts?.[xf.fontId ?? 0],
          fill = styles.Fills?.[xf.fillId ?? 0];
        const color = (rgb?: string) =>
          rgb && /^(?:[A-Fa-f\d]{2})?[A-Fa-f\d]{6}$/.test(rgb) ? '#' + rgb.slice(-6) : undefined;
        sheet.cells[ref].unlocked = formats[index]?.unlocked;
        sheet.cells[ref].style = {
          ...formats[index]?.style,
          font: fontName(font?.name),
          strike: !!font?.strike,
          ...sheet.cells[ref].style,
          bold: Boolean(font?.bold),
          italic: Boolean(font?.italic),
          underline: Boolean(font?.underline),
          size: font?.sz && font.sz >= 8 && font.sz <= 72 ? font.sz : undefined,
          color: color(font?.color?.rgb),
          background: color(fill?.fgColor?.rgb),
          border: Boolean(xf.borderId),
          align: ['left', 'center', 'right'].includes(xf.alignment?.horizontal ?? '')
            ? (xf.alignment!.horizontal as 'left' | 'center' | 'right')
            : undefined,
          wrap: Boolean(xf.alignment?.wrapText),
        };
      }
    const pane = xml.match(/<(?:\w+:)?pane\b[^>]*>/)?.[0];
    if (pane && attr(pane, 'state') === 'frozen') {
      sheet.freeze = Math.min(10, Number(attr(pane, 'ySplit')) || 0);
      sheet.freezeCols = Math.min(3, Number(attr(pane, 'xSplit')) || 0);
    }
  });
  return entries;
}
