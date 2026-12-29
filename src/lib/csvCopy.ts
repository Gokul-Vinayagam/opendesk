import { createTextFile, downloadFile } from './storage';
export function csvCopy(rows: string[][]) {
  const width = rows.reduce((n, row) => Math.max(n, row.length), 0);
  function quote(cell: string) {
    const protect = /^[\s\p{Cf}]*[=+@\-＝＋－＠]/u.test(cell) && !/^[-+]\d+(\.\d+)?$/.test(cell);
    return '"' + (protect ? "'" : '') + cell.replaceAll('"', '""') + '"';
  }
  return (
    '\ufeff' +
    rows
      .map((row) => Array.from({ length: width }, (_, i) => quote(row[i] ?? '')).join(','))
      .join('\r\n')
  );
}
export function downloadRows(rows: string[][], name: string) {
  const blob = new Blob([csvCopy(rows)], { type: 'text/csv;charset=utf-8' });
  downloadFile({ ...createTextFile(name + '.csv'), blob, size: blob.size, type: blob.type });
}
