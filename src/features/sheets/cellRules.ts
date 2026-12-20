import { position, rangeOf, scalar, type Sheet } from './model';
export function matchesCell(range: string, ref: string) {
  const { s, e } = rangeOf(range),
    p = position(ref);
  return p.r >= s.r && p.r <= e.r && p.c >= s.c && p.c <= e.c;
}
export function listChoices(sheet: Sheet, ref: string) {
  return sheet.rules.find((r) => r.kind === 'list' && matchesCell(r.range, ref))?.values;
}
export function choiceInput(value: string) {
  return value.startsWith('=') || value.startsWith("'") || String(scalar(value)) !== value
    ? "'" + value
    : value;
}
export function dateSerial(input: string) {
  if (
    !/^\d{4}-\d\d-\d\d$/.test(input) ||
    input < '1900-01-01' ||
    Number.isNaN(Date.parse(input)) ||
    new Date(input).toISOString().slice(0, 10) !== input
  )
    throw new Error('Enter a date as YYYY-MM-DD from 1900 onward.');
  return (Date.parse(input) - Date.UTC(1899, 11, 30)) / 86400000 - (input < '1900-03-01' ? 1 : 0);
}
export function restoreDates(sheet: Sheet) {
  const ranges = sheet.rules.filter((r) => r.kind === 'date');
  if (!ranges.length) return;
  for (const [key, cell] of Object.entries(sheet.cells)) {
    const n = Number(cell.input);
    if (
      !Number.isInteger(n) ||
      n < 1 ||
      n > 2958465 ||
      n === 60 ||
      !ranges.some((r) => matchesCell(r.range, key))
    )
      continue;
    cell.input = new Date(Date.UTC(1899, 11, 30) + (n + (n < 60 ? 1 : 0)) * 86400000)
      .toISOString()
      .slice(0, 10);
  }
}
