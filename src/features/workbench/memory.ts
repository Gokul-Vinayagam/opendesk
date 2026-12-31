export function memoryPairs(raw: string, reverse = false) {
  const entries = new Map<string, string>();
  if (raw.length > 100000) throw Error('Use up to 100,000 characters in translation memory.');
  for (const [i, line] of raw.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    const parts = line.split(line.includes('\t') ? '\t' : '|').map((t) => t.trim());
    if (parts.length !== 2 || parts.some((v) => !v || v.length > 2000) || entries.size >= 1000)
      throw Error(
        'Check translation row ' + (i + 1) + '. Use two entries per row and up to 1,000 pairs.',
      );
    const key = parts[reverse ? 1 : 0].normalize('NFC'),
      value = parts[reverse ? 0 : 1];
    if (entries.has(key) && entries.get(key) !== value)
      throw Error('Conflicting translations on row ' + (i + 1) + '.');
    entries.set(key, value);
  }
  return entries;
}
export function translateSaved(text: string, raw: string, reverse = false) {
  const pairs = memoryPairs(raw, reverse);
  let matched = 0,
    remaining = 0,
    total = text.length;
  if (!pairs.size) throw Error('Add translation pairs first.');
  const result = text.replace(/[^\n\r\t]+/g, (line) => {
    const term = line.trim();
    if (!term) return line;
    const found = pairs.get(term.normalize('NFC'));
    if (!found) {
      remaining++;
      return line;
    }
    total += found.length - term.length;
    if (total > 200000) throw Error('Result too long. Translate fewer lines.');
    matched++;
    return line.replace(term, () => found);
  });
  return { result, matched, remaining };
}

export function auditTranslations(text: string, raw: string, reverse = false) {
  const pairs = memoryPairs(raw, reverse),
    missing = new Map<string, { row: number; column: number; count: number }>();
  let matched = 0,
    remaining = 0;
  for (const [row, line] of text.split(/\r\n?|\n/).entries()) {
    for (const [column, cell] of line.split('\t').entries()) {
      const key = cell.trim().normalize('NFC');
      if (!key) continue;
      if (pairs.has(key)) {
        matched++;
        continue;
      }
      remaining++;
      const prev = missing.get(key);
      if (prev) prev.count++;
      else missing.set(key, { row: row + 1, column: column + 1, count: 1 });
    }
  }
  const summary =
    matched + ' matched · ' + remaining + ' untranslated · ' + missing.size + ' unique gaps';
  const result = [
    summary,
    ...Array.from(
      missing,
      ([key, p]) => 'Row ' + p.row + ', cell ' + p.column + ' · ' + p.count + '× · ' + key,
    ),
  ].join('\n');
  if (result.length > 200000) throw Error('Report too large. Review fewer lines.');
  return { summary, result };
}

export function mergePairs(current: string, incoming: string) {
  const entries = memoryPairs(current);
  const extra: string[] = [];
  for (const [key, value] of memoryPairs(incoming)) {
    if (entries.has(key)) continue;
    entries.set(key, value);
    extra.push(key + '\t' + value);
  }
  const result = [current, ...extra].join('\n');
  memoryPairs(result);
  return result;
}

export function translateSentences(text: string, raw: string, reverse = false) {
  const entries = memoryPairs(raw, reverse);
  if (!entries.size) throw Error('Add translation pairs first.');
  let matched = 0,
    remaining = 0,
    length = text.length;
  const result = text
    .split(/(\r?\n|\t|(?<=[.!?。！？।]) +)/u)
    .map((part) => {
      const key = part.trim();
      if (!key) return part;
      const value = entries.get(key.normalize('NFC'));
      if (!value) {
        remaining++;
        return part;
      }
      matched++;
      length += value.length - key.length;
      if (length > 200000) throw Error('Translate fewer sentences.');
      return part.replace(key, () => value);
    })
    .join('');
  return { matched, remaining, result };
}

// Review exact entries only. Do not guess a translated amount or repair it automatically.
export function translationChecks(text: string, raw: string, reverse = false) {
  const pairs = memoryPairs(raw, reverse);
  if (!pairs.size) throw Error('Add translation pairs first.');
  const issues: string[] = [];
  let reviewed = 0;
  const seen = new Set<string>();
  text.split(/\r\n?|\n/).forEach((line, i) =>
    line.split('\t').forEach((v, j) => {
      const key = v.trim().normalize('NFC'),
        value = pairs.get(key);
      if (!value || seen.has(key)) return;
      seen.add(key);
      reviewed++;
      const differences = changedValues(key, value);
      if (differences.length)
        issues.push(
          'Row ' +
            (i + 1) +
            ', cell ' +
            (j + 1) +
            ' · ' +
            differences.join(', ') +
            '\n' +
            key +
            '\n' +
            value,
        );
    }),
  );
  const summary = reviewed + ' distinct matches · ' + issues.length + ' to review';
  const result = [summary, ...issues].join('\n\n');
  if (result.length > 200000) throw Error('Review fewer lines.');
  return { summary, result };
}

export function changedValues(key: string, value: string) {
  const tokens = (s: string, pattern: RegExp) => (s.match(pattern) ?? []).sort().join('\u0000');
  const check = (s: string, t: string, re: RegExp) => tokens(s, re) !== tokens(t, re);
  const differences = [];
  if (check(key, value, /[+-]?\p{Nd}+(?:[,.]\p{Nd}+)*%?/gu)) differences.push('numbers');
  if (check(key, value, /\{\{[^{}]+\}\}/g)) differences.push('placeholders');
  if (check(key, value, /https?:\/\/[^\s]+/gi)) differences.push('links');
  if (check(key, value, /[\p{L}\p{N}._%+-]{1,128}@[\p{L}\p{N}.-]{1,255}\.[\p{L}]{2,}/gu))
    differences.push('email addresses');
  if (check(key, value, /\p{Sc}/gu)) differences.push('currency symbols');
  if (check(key, value, /%(?:\d+\$)?[sdif]|\{\d+\}/g)) differences.push('format codes');
  return differences;
}
