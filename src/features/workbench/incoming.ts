export function incomingRows(input: string, csv = false) {
  const raw = input
    .replace(/^\ufeff/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n$/, '');
  if (!csv) return raw.split('\n').map((r) => r.split('\t'));
  const rows: string[][] = [];
  let row: string[] = [],
    cell = '',
    quoted = false,
    closed = false;
  for (let i = 0; i <= raw.length; i++) {
    const c = raw[i] ?? '\n';
    if (quoted) {
      if (c !== '"') cell += c;
      else if (raw[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (c === ',' || c === '\n') {
      row.push(cell);
      cell = '';
      closed = false;
      if (row.length > 100 || rows.length >= 8000)
        throw Error('Use up to 100 columns and 8,000 rows.');
      if (c === '\n') {
        rows.push(row);
        row = [];
      }
    } else if (closed || (c === '"' && cell))
      throw Error('Check quotation marks in CSV row ' + (rows.length + 1) + '.');
    else if (c === '"') quoted = true;
    else cell += c;
  }
  if (quoted) throw Error('Missing closing quotation mark in CSV.');
  return rows;
}
export function csvToTabs(input: string) {
  const rows = incomingRows(input, true);
  if (
    rows.some((r) => r.length !== rows[0].length || r.some((v) => /[\n\t]/.test(v))) ||
    rows.length * rows[0].length > 50000
  )
    throw Error(
      'Use a rectangular CSV of up to 50,000 cells without line breaks or tabs inside cells.',
    );
  return rows.map((r) => r.join('\t'));
}
