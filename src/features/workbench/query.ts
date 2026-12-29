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
export function searchTerms(input: string) {
  const filters: RegExp[] = [];
  const required: string[] = [],
    excluded: string[] = [],
    keywords: string[] = [];
  for (const part of normal(input).matchAll(/(?:^|\s)(-?)(?:"([^"]+)"|(\S+))/gu)) {
    const [, minus, quoted, word] = part;
    if (!minus && word?.startsWith('type:') && Object.hasOwn(topics, word.slice(5))) {
      filters.push(topics[word.slice(5) as keyof typeof topics]);
      continue;
    }
    if (minus) excluded.push(quoted ?? word);
    else if (quoted) required.push(quoted);
    else keywords.push(word);
  }
  return {
    keywords: keywords.join(' '),
    phrases: required.length,
    match: (s: string) => {
      if (filters.length && !filters.some((r) => r.test(s))) return false;
      if (!required.length && !excluded.length) return true;
      const v = normal(s);
      return required.every((r) => v.includes(r)) && !excluded.some((r) => v.includes(r));
    },
  };
}
