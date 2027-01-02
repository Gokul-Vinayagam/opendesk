import { compileChecks, type Rule } from './columnChecks';
export function auditRows(
  rows: string[][],
  key = 0,
  skip = 1,
  offset = 0,
  rules: Rule[] = [],
  held?: Set<number>,
) {
  const checks = compileChecks(rules, held);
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
    if (id && original !== undefined) held?.add(original);
    if (duplicate !== undefined) issues.push('Duplicate of row ' + duplicate);
    else if (id && original !== undefined) issues.push('Key conflicts with row ' + original);
    if (duplicate === undefined) seen.set(signature, row);
    if (id && original === undefined) keys.set(id, row);
    for (const check of checks) {
      const issue = check(values, row);
      if (issue) issues.push(issue);
    }
    if (issues.length) {
      held?.add(row);
      findings.push({ row, issue: issues.join(' · '), values });
    }
  }
  return findings;
}
// Reports reference the first occurrence. Exports hold back that first row too.
export function partitionRows(
  rows: string[][],
  key: number,
  header: number,
  offset: number,
  rules: Rule[],
) {
  const held = new Set<number>();
  const issues = auditRows(rows, key, header, offset, rules, held);
  const passing = rows.slice(0, header),
    excluded = rows.slice(0, header);
  for (let i = header; i < rows.length; i++)
    (held.has(i + 1 + offset) ? excluded : passing).push(rows[i]);
  return { issues, passing, excluded, held };
}
export function auditLines(lines: string[], required = false, keep: boolean | 'excluded' = false) {
  if (lines.length > 25000) throw Error('Review up to 25,000 rows at a time.');
  const rows = lines.map((line) => line.split('\t'));
  if (rows.at(-1)?.length === 1 && rows.at(-1)?.[0] === '') rows.pop();
  if (required && (rows[0]?.length ?? 0) > 100) throw Error('Use up to 100 columns.');
  const { issues, passing, excluded } = partitionRows(
    rows,
    0,
    1,
    0,
    required ? (rows[0] ?? []).map((_, column) => ({ column, kind: 'required', value: '' })) : [],
  );
  if (keep) return (keep === true ? passing : excluded).map((r) => r.join('\t'));
  return issues.length
    ? issues.map(({ row, issue }) => 'Row ' + row + ' · ' + issue)
    : ['No issues found using column 1 as the key.'];
}
