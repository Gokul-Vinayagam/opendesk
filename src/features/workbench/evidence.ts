import { analyze } from './analysis';
export function evidence(source: string, query: string) {
  const { results } = analyze(source, query, 12);
  if (!results) return 'No relevant passages found.';
  const lines = results.split('\n\n');
  const amount =
    /(?:[₹$€£¥]|\b(?:INR|USD|GBP|EUR))\s?\d+(?:,\d+)*(?:\.\d+)?|\b\d+(?:,\d+)*(?:\.\d+)?\s?(?:%|million|lakh|crore|kg|km|hours?|days?)|\b\d{4}-\d\d-\d\d\b/gi;
  const groups = new Map<string, Set<string>>();
  for (const line of lines) {
    const number = line.match(/^\[\d+\]/)?.[0] ?? '';
    for (const token of line.match(amount) ?? []) {
      const refs = groups.get(token) ?? new Set<string>();
      refs.add(number);
      groups.set(token, refs);
    }
  }
  const figures = [...groups]
    .slice(0, 30)
    .map(([value, refs]) => value + '  ' + [...refs].join(' '));
  return [
    figures.length ? 'Dates and figures\n' + figures.join('\n') : '',
    'Relevant passages\n' + lines.join('\n\n'),
  ]
    .filter(Boolean)
    .join('\n\n');
}
