export function sharedPhrases(results: string[]) {
  const hits = new Map<string, Map<number, number>>();
  let remaining = 200000;
  for (const [index, result] of results.entries()) {
    if (result.length > remaining)
      throw Error('Choose fewer sources to compare up to 200,000 result characters.');
    remaining -= result.length;
    for (const line of result.split('\n')) {
      const match = line.match(/^\[(\d+)\] (.+)/);
      if (!match) continue;
      const words =
        match[2]
          .split(' · ')[0]
          .normalize()
          .toLowerCase()
          .match(/[\p{L}\p{N}][\p{M}\p{L}\p{N}’-]*/gu) ?? [];
      for (let i = 2; i < words.length; i++) {
        const phrase = words.slice(i - 2, i + 1).join(' ');
        if (phrase.length < 10 || phrase.length > 160) continue;
        const sources = hits.get(phrase) ?? new Map<number, number>();
        if (!sources.has(index)) sources.set(index, Number(match[1]));
        hits.set(phrase, sources);
      }
    }
  }
  return Array.from(hits, ([phrase, sources]) => ({ phrase, sources }))
    .filter((v) => v.sources.size > 1)
    .sort((a, b) => b.sources.size - a.sources.size || a.phrase.localeCompare(b.phrase))
    .slice(0, 30);
}
