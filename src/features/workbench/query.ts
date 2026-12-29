const normal = (s: string) =>
  s.normalize('NFC').replace(/[“”]/g, '"').toLowerCase().replace(/\s+/gu, ' ').trim();
export const topics = {
  risk: /\b(risks?|blocked|unresolved|pending|overdue|delayed)\b|ஆபத்து|தாமதம்|जोखिम|लंबित/iu,
  decision:
    /\b(decided|decisions?|approved|rejected|agreed|confirmed)\b|முடிவு|ஒப்புதல்|निर्णय|स्वीकृत/iu,
  action: /\b(todo|due|owner|follow[- ]?up|deadline|must)\b|வேண்டும்|காலக்கெடு|करना है|करें|समय सीमा/iu,
  question: /[?？]/u,
  amount: /[₹$€£¥]\s*\d|\d\s*%|\b(INR|USD|GBP|EUR|million|lakh|crore)\b/iu,
};
function validDate(s: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const date = new Date(s + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === s;
}
export function searchTerms(input: string) {
  let since = '',
    until = '';
  const filters: RegExp[] = [];
  const required: string[] = [],
    excluded: string[] = [],
    keywords: string[] = [];
  for (const part of normal(input).matchAll(/(?:^|\s)(-?)(?:"([^"]+)"|(\S+))/gu)) {
    const [, minus, quoted, word] = part;
    if (!minus && word && /^(since|until):/.test(word)) {
      const date = word.split(':').slice(1).join(':');
      if (!validDate(date)) throw Error('Use dates like since:2026-01-01 or until:2026-12-31.');
      if (word.startsWith('since:')) since = date;
      else until = date;
      continue;
    }
    if (!minus && word?.startsWith('type:') && Object.hasOwn(topics, word.slice(5))) {
      filters.push(topics[word.slice(5) as keyof typeof topics]);
      continue;
    }
    if (minus) excluded.push(quoted ?? word);
    else if (quoted) required.push(quoted);
    else keywords.push(word);
  }
  if (since && until && since > until) throw Error('Start date must be before the end date.');
  return {
    keywords: keywords.join(' '),
    phrases: required.length,
    match: (s: string) => {
      if (
        (since || until) &&
        !s
          .match(/\b\d{4}-\d{2}-\d{2}\b/g)
          ?.some((d) => validDate(d) && (!since || d >= since) && (!until || d <= until))
      )
        return false;
      if (filters.length && !filters.some((r) => r.test(s))) return false;
      if (!required.length && !excluded.length) return true;
      const v = normal(s);
      return required.every((r) => v.includes(r)) && !excluded.some((r) => v.includes(r));
    },
  };
}
