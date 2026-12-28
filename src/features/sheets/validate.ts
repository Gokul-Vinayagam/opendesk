import { extraCell, extraSheet } from './desk/properties';
import { checkSpec } from './pivot';
import { rangeOf, type Book } from './model';
export function readNative(text: string): Book {
  if (text.length > 30_000_000) throw new Error('Workbook exceeds the 30 MB project limit.');
  const book = JSON.parse(text) as Book;
  if (
    !book ||
    typeof book !== 'object' ||
    book.version !== 1 ||
    typeof book.name !== 'string' ||
    !Array.isArray(book.sheets) ||
    !book.sheets.length ||
    book.sheets.length > 100 ||
    !book.names ||
    typeof book.names !== 'object'
  )
    throw new Error('Invalid OpenDesk workbook.');
  if (
    book.importWarnings &&
    (!Array.isArray(book.importWarnings) || book.importWarnings.some((v) => typeof v !== 'string'))
  )
    throw new Error('Invalid workbook notices.');
  let count = 0;
  const names = new Set<string>();
  for (const sheet of book.sheets) {
    if (
      typeof sheet.id !== 'string' ||
      typeof sheet.name !== 'string' ||
      names.has(sheet.name.toLowerCase()) ||
      !sheet.cells ||
      !Array.isArray(sheet.merges) ||
      !Array.isArray(sheet.rules) ||
      !Array.isArray(sheet.conditions) ||
      !Array.isArray(sheet.charts) ||
      !sheet.filters ||
      !sheet.widths
    )
      throw new Error('Invalid worksheet structure.');
    extraSheet(sheet);
    names.add(sheet.name.toLowerCase());
    if (sheet.pivot) {
      checkSpec(sheet.pivot);
      if (!sheet.protected || sheet.id === sheet.pivot.source)
        throw new Error('Invalid linked pivot.');
    }
    if (
      !Number.isInteger(sheet.rows) ||
      sheet.rows < 1 ||
      sheet.rows > 50000 ||
      !Number.isInteger(sheet.cols) ||
      sheet.cols < 1 ||
      sheet.cols > 1000
    )
      throw new Error('Invalid worksheet dimensions.');
    if (
      !Number.isInteger(sheet.freeze) ||
      sheet.freeze < 0 ||
      sheet.freeze > 10 ||
      !Number.isInteger(sheet.freezeCols) ||
      sheet.freezeCols < 0 ||
      sheet.freezeCols > 3
    )
      throw new Error('Invalid frozen panes.');
    for (const [key, cell] of Object.entries(sheet.cells)) {
      extraCell(cell);
      rangeOf(key);
      if (++count > 200000 || typeof cell.input !== 'string' || cell.input.length > 32767)
        throw new Error('Workbook exceeds safe cell limits.');
      if (cell.style) {
        if (typeof cell.style !== 'object') throw new Error('Invalid cell style.');
        if (cell.style.align && !['left', 'right', 'center'].includes(cell.style.align))
          throw new Error('Invalid cell alignment.');
        if (
          cell.style.format !== undefined &&
          (typeof cell.style.format !== 'string' || cell.style.format.length > 255)
        )
          throw new Error('Invalid number format.');
        for (const flag of [
          cell.style.bold,
          cell.style.italic,
          cell.style.underline,
          cell.style.wrap,
          cell.style.border,
        ])
          if (flag !== undefined && typeof flag !== 'boolean')
            throw new Error('Invalid cell style flag.');
        for (const color of [cell.style.color, cell.style.background])
          if (color && !/^#[0-9a-f]{6}$/i.test(color)) throw new Error('Invalid cell color.');
        if (
          cell.style.size !== undefined &&
          (!Number.isFinite(cell.style.size) || cell.style.size < 8 || cell.style.size > 72)
        )
          throw new Error('Invalid font size.');
      }
      if (
        cell.comment !== undefined &&
        (typeof cell.comment !== 'string' || cell.comment.length > 32767)
      )
        throw new Error('Invalid cell comment.');
      if (cell.spark) rangeOf(cell.spark);
    }
    for (const range of sheet.merges) rangeOf(range);
    for (const rule of sheet.rules) {
      rangeOf(rule.range);
      if (
        (rule.whole !== undefined && typeof rule.whole !== 'boolean') ||
        !['number', 'list', 'date'].includes(rule.kind)
      )
        throw new Error('Invalid validation rule.');
      for (const n of [rule.min, rule.max])
        if (n !== undefined && !Number.isFinite(n)) throw new Error('Invalid validation bound.');
      if (
        rule.kind === 'list' &&
        (!Array.isArray(rule.values) ||
          rule.values.length > 100 ||
          rule.values.some((v) => typeof v !== 'string'))
      )
        throw new Error('Invalid validation list.');
    }
    for (const rule of sheet.conditions) {
      rangeOf(rule.range);
      if (
        !['greater', 'less', 'equal'].includes(rule.operator) ||
        typeof rule.value !== 'string' ||
        !/^#[0-9a-f]{6}$/i.test(rule.color)
      )
        throw new Error('Invalid condition color.');
    }
    for (const chart of sheet.charts) rangeOf(chart.range);
    if (sheet.printArea) rangeOf(sheet.printArea);
    for (const width of Object.values(sheet.widths))
      if (!Number.isFinite(width) || width < 60 || width > 500)
        throw new Error('Invalid column width.');
  }
  for (const name of Object.values(book.names)) rangeOf(name.range);
  return book;
}
