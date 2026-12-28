import { analyze } from './analysis';
// Build a sparse sentence graph. Cap posting lists for very common words.
export function brief(source: string) {
  const analysis = analyze(source);
  const sentences = source
    .split(/\r?\n+|(?<=[.!?。！？।])\s+/u)
    .map((t) => t.trim())
    .filter(Boolean);
  const words = sentences.map(
    (t) => new Set(t.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}’-]{2,}/gu)),
  );
  const index = new Map<string, number[]>();
  words.forEach((set, i) => {
    for (const word of set) {
      const list = index.get(word) ?? [];
      if (list.length < 41) list.push(i);
      index.set(word, list);
    }
  });
  const scores = sentences.map(() => new Map<number, number>());
  for (const indices of index.values()) {
    if (indices.length > 40 || indices.length < 2) continue;
    const weight = Math.log(1 + sentences.length / indices.length);
    for (const i of indices)
      for (const j of indices)
        if (j !== i)
          scores[i].set(
            j,
            (scores[i].get(j) ?? 0) + weight / Math.sqrt(words[i].size * words[j].size),
          );
  }
  const total = scores.map((m) => Array.from(m.values()).reduce((a, b) => a + b, 0));
  let rank = sentences.map(() => 1);
  for (let step = 0; step < 12; step++) {
    const next = sentences.map(() => 0.15);
    scores.forEach((row, i) => {
      for (const [j, v] of row) next[j] += ((0.85 * v) / total[i]) * rank[i];
    });
    rank = next;
  }
  const ranked = sentences
    .map((text, i) => ({ text, i, weight: rank[i] }))
    .sort((a, b) => b.weight - a.weight);
  const chosen = new Set<number>();
  const seen = new Set<string>();
  const sections: string[] = [];
  for (const [label, pattern, n] of [
    [
      'Decisions',
      /\b(approved|agreed|decided|adopted|rejected|resolved)\b|முடிவு|தீர்மானம்|निर्णय|स्वीकृत/iu,
      4,
    ],
    [
      'Actions and dates',
      /\b(due|must|owner|todo|deadline|will|follow[- ]up)\b|\d{4}-\d\d-\d\d|வேண்டும்|காலக்கெடு|समय सीमा|करना है/iu,
      5,
    ],
    ['Risks and open questions', /[?？]|\b(blocked|risk|unresolved|pending)\b|ஆபத்து|जोखिम/iu, 4],
    ['Amounts and measures', /[₹$€£]\s*\d|\d\s*%|\b(billion|million|lakh|crore)\b/iu, 4],
    ['Key passages', /./u, 4],
  ] as const) {
    const group = [];
    for (const item of ranked) {
      if (chosen.has(item.i) || seen.has(item.text) || !pattern.test(item.text)) continue;
      chosen.add(item.i);
      seen.add(item.text);
      group.push(item);
      if (group.length === n) break;
    }
    if (group.length)
      sections.push(
        label +
          '\n' +
          group
            .sort((a, b) => a.i - b.i)
            .map((o) => '[' + (o.i + 1) + '] ' + o.text)
            .join('\n'),
      );
  }
  return ['Topics · ' + analysis.topics.join(' · '), ...sections].join('\n\n');
}
