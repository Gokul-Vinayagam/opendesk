export function transformTable(
  lines: string[],
  step:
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
