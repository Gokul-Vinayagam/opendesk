export function transformTable(
  lines: string[],
  step:
    | 'fill down first TSV column'
    | 'sort TSV records by first column'
    | 'trim TSV cells'
    | 'remove exact duplicate TSV records'
    | 'list conflicting TSV keys'
    | 'transpose TSV table',
) {
  const source = lines.at(-1) === '' ? lines.slice(0, -1) : lines;
  if (!source.length || source.length > 8000) throw Error('Use a table of up to 8,000 rows.');
  const rows = source.map((line) => line.split('\t'));
  const width = rows[0].length;
  if (width > 100 || width * rows.length > 50000 || rows.some((r) => r.length !== width))
    throw Error('Use equal row lengths, up to 100 columns and 50,000 cells.');
  if (step === 'fill down first TSV column') {
    let last = '',
      budget = 200000;
    return rows.map((row, i) => {
      if (!i || row.every((v) => !v.trim())) last = '';
      else if (row[0].trim()) last = row[0];
      else if (last) row[0] = last;
      const line = row.join('\t');
      if ((budget -= line.length + 1) < 0) throw Error('Reduce the output size.');
      return line;
    });
  }
  if (step === 'sort TSV records by first column') {
    const order = new Intl.Collator(undefined, { numeric: true });
    return [
      source[0],
      ...rows
        .slice(1)
        .sort((a, b) => order.compare(a[0], b[0]))
        .map((row) => row.join('\t')),
    ];
  }
  if (step === 'transpose TSV table')
    return rows[0].map((_, i) => rows.map((r) => r[i]).join('\t'));
  if (step === 'trim TSV cells') return rows.map((r) => r.map((s) => s.trim()).join('\t'));
  if (step === 'remove exact duplicate TSV records')
    return [source[0], ...new Set(source.slice(1))];
  const first = new Map<string, string>(),
    conflicts = new Set<string>();
  for (let i = 1; i < source.length; i++) {
    const key = rows[i][0].trim().normalize();
    if (!key) throw Error('Blank key in row ' + (i + 1) + '.');
    if (first.has(key) && first.get(key) !== source[i]) conflicts.add(key);
    else first.set(key, source[i]);
  }
  return source.filter((_, i) => i === 0 || conflicts.has(rows[i][0].trim().normalize()));
}
