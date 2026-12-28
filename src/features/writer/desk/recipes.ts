export const steps = [
  'Uppercase',
  'Lowercase',
  'Title case',
  'Sentence case',
  'Trim spaces',
  'Fix punctuation',
  'Remove repeated words',
  'Sort lines',
  'Remove duplicate lines',
  'Number lines',
  'Shorten phrases',
  'Expand contractions',
];
export function transform(text: string, cmd: string) {
  switch (cmd) {
    case 'Uppercase':
      return text.toLocaleUpperCase();
    case 'Lowercase':
      return text.toLocaleLowerCase();
    case 'Title case':
      return text.toLocaleLowerCase().replace(/(^|\s)(\p{L})/gu, (c) => c.toLocaleUpperCase());
    case 'Sentence case':
      return text.replace(/(^|[.!?]\s+)(\p{L})/gu, (c) => c.toLocaleUpperCase());
    case 'Trim spaces':
      return text.replace(/[ \t]+/g, ' ').replace(/^ +| +$/gm, '');
    case 'Fix punctuation':
      return text.replace(/[ \t]+([.,!?])/g, '$1').replace(/([,!?])(?=[a-z])/gi, '$1 ');
    case 'Remove repeated words':
      return text.replace(/\b([a-z]+)(?:[ \t]+\1\b)+/gi, '$1');
    case 'Sort lines':
      return text
        .split('\n')
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
        .join('\n');
    case 'Number lines':
      return text
        .split('\n')
        .map((l, i) => i + 1 + '. ' + l)
        .join('\n');
    case 'Remove duplicate lines':
      return [...new Set(text.split('\n'))].join('\n');
    case 'Shorten phrases':
      return text
        .replace(/\bin order to\b/gi, 'to')
        .replace(/\bdue to the fact that\b/gi, 'because')
        .replace(/\bat this point in time\b/gi, 'now')
        .replace(/\bin the event that\b/gi, 'if');
    case 'Expand contractions':
      return text
        .replace(/\bcan't\b/gi, 'cannot')
        .replace(/\bdon't\b/gi, 'do not')
        .replace(/\bwon't\b/gi, 'will not')
        .replace(/\bI'm\b/gi, 'I am')
        .replace(/\bwe're\b/gi, 'we are');
    default:
      throw Error('Unsupported automation step.');
  }
}
export function recipe(text: string, names: string[]) {
  if (names.length > 20 || names.some((n) => !steps.includes(n)))
    throw Error('Use up to 20 built-in steps.');
  return names.reduce(transform, text);
}
export function proof(text: string, mode: string) {
  const issues: string[] = [];
  const patterns: [RegExp, string][] =
    mode === 'Agreement checklist'
      ? [
          [/\bparties\b/i, 'Parties'],
          [/\b(term|duration)\b/i, 'Duration'],
          [/\b(payment|fees)\b/i, 'Payment terms'],
          [/\btermination\b/i, 'Termination'],
          [/\bgoverning law\b/i, 'Governing law'],
          [/\bsigned|signature/i, 'Signature'],
        ]
      : [
          [/\babstract\b/i, 'Abstract'],
          [/\bintroduction\b/i, 'Introduction'],
          [/\b(method|methodology|methods)\b/i, 'Methods'],
          [/\bresults\b/i, 'Results'],
          [/\bconclusion/i, 'Conclusion'],
          [/\b(references|bibliography)\b/i, 'Sources'],
        ];
  if (mode !== 'Proofread')
    return patterns.map(([re, s]) => (re.test(text) ? 'Found · ' : 'Check · ') + s);
  for (const [i, line] of text.split('\n').entries()) {
    if (issues.length >= 100) break;
    const reason = [
      /\b([a-z]+)\s+\1\b/i.test(line) && 'Repeated word',
      /[ \t]{2,}/.test(line) && 'Extra space',
      /\s+[,.!?]|[!?]{2,}/.test(line) && 'Punctuation',
      line.split(/\s+/).length > 110 && 'Long paragraph',
    ].filter(Boolean);
    if (reason.length) issues.push(i + 1 + ' · ' + reason.join(', ') + ' — ' + line.slice(0, 140));
  }
  return issues;
}
