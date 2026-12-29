export function auditRows(rows: string[][], key = 0, skip = 1, offset = 0) {
  const seen = new Map<string, number>(),
    keys = new Map<string, number>();
  const findings: { row: number; issue: string; values: string[] }[] = [];
  const width = rows[0]?.length ?? 0;
  for (let i = skip; i < rows.length; i++) {
    const values = rows[i],
      row = i + 1 + offset,
      id = (values[key] ?? '').trim(),
      signature = JSON.stringify(values);
    const issues: string[] = [];
    if (values.length !== width)
      issues.push('Expected ' + width + ' columns, found ' + values.length);
    if (!id) issues.push('Missing key');
    const duplicate = seen.get(signature),
      original = keys.get(id);
    if (duplicate !== undefined) issues.push('Duplicate of row ' + duplicate);
    else if (id && original !== undefined) issues.push('Key conflicts with row ' + original);
    if (duplicate === undefined) seen.set(signature, row);
    if (id && original === undefined) keys.set(id, row);
    if (issues.length) findings.push({ row, issue: issues.join(' · '), values });
  }
  return findings;
}
export function auditLines(lines: string[]) {
  if (lines.length > 25000) throw Error('Review up to 25,000 rows at a time.');
  const rows = lines.map((line) => line.split('\t'));
  if (rows.at(-1)?.length === 1 && rows.at(-1)?.[0] === '') rows.pop();
  const issues = auditRows(rows);
  return issues.length
    ? issues.map(({ row, issue }) => 'Row ' + row + ' · ' + issue)
    : ['No issues found using column 1 as the key.'];
}
