const normal = (s: string) =>
  s.normalize('NFC').replace(/[“”]/g, '"').toLowerCase().replace(/\s+/gu, ' ').trim();
export function searchTerms(input: string) {
  const required: string[] = [],
    excluded: string[] = [],
    keywords: string[] = [];
  for (const part of normal(input).matchAll(/(?:^|\s)(-?)(?:"([^"]+)"|(\S+))/gu)) {
    const [, minus, quoted, word] = part;
    if (minus) excluded.push(quoted ?? word);
    else if (quoted) required.push(quoted);
    else keywords.push(word);
  }
  return {
    keywords: keywords.join(' '),
    phrases: required.length,
    match: (s: string) => {
      if (!required.length && !excluded.length) return true;
      const v = normal(s);
      return required.every((r) => v.includes(r)) && !excluded.some((r) => v.includes(r));
    },
  };
}
