export function repair(rows: string[][], action: string, at: number) {
  if (!Number.isInteger(at) || at < 0) throw Error('Choose a row or column number.');
  if (action === 'wraps') {
    const out: string[][] = [];
    if (!rows.some((row) => at < row.length)) throw Error('Choose a column containing record IDs.');
    for (const row of rows) {
      const prev = out.at(-1);
      if (out.length > 1 && prev?.[at]?.trim() && !row[at]?.trim() && row.some((v) => v.trim())) {
        row.forEach((cell, i) => {
          if (cell.trim()) prev[i] = [prev[i], cell].filter(Boolean).join(' ');
        });
      } else out.push(row.slice());
    }
    if (out.length === rows.length) throw Error('No wrapped rows found for this key column.');
    return out.map((r) => r.join('\t')).join('\n');
  }
  const result = rows.map((row) => row.slice());
  if (action === 'join' || action === 'remove') {
    if (!result[at] || result.length === 1) throw Error('Choose an existing row.');
    if (action === 'join') {
      const a = result[at],
        b = result[at + 1];
      if (!b) throw Error('Choose a row with another row below it.');
      result.splice(
        at,
        2,
        Array.from({ length: Math.max(a.length, b.length) }, (_, i) =>
          [a[i], b[i]].filter(Boolean).join(' '),
        ),
      );
    } else result.splice(at, 1);
  } else {
    const max = Math.max(...result.map((r) => r.length));
    if (at >= max || max === 1) throw Error('Choose a column in a multi-column table.');
    if (action === 'merge' && at + 1 >= max)
      throw Error('Choose a column with another column to the right.');
    for (const [i, row] of result.entries()) {
      if (action === 'merge') row.splice(at, 2, [row[at], row[at + 1]].filter(Boolean).join(' '));
      else if (action === 'fill' && i > 1 && !row[at]) {
        const previous = result[i - 1];
        row[at] = previous[at] ?? '';
      } else if (action === 'delete') row.splice(at, 1);
    }
  }
  return result.map((r) => r.join('\t')).join('\n');
}
