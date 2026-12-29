type Hit = { source: number; number: number; text: string; values: string };
export function numberReview(results: string[]) {
  const groups = new Map<string, Hit[]>();
  let budget = 200000;
  for (const [source, result] of results.entries()) {
    budget -= result.length;
    if (budget < 0) throw Error('Choose fewer sources to compare up to 200,000 characters.');
    for (const line of result.split('\n')) {
      const entry = line.match(/^\[(\d+)\] (.+)/);
      if (!entry) continue;
      const text = entry[2].split(' · ')[0].normalize();
      const numbers = /[+\-−]?\p{Nd}+(?:[.,]\p{Nd}+)*%?/gu;
      const hits = text.match(numbers);
      if (!hits || text.length > 2500) continue;
      const key = text.replace(numbers, '#').toLowerCase().replace(/\s+/g, ' ').trim();
      if (!/\p{L}/u.test(key)) continue;
      const group = groups.get(key) ?? [];
      group.push({ source, number: Number(entry[1]), text, values: hits.join('|') });
      groups.set(key, group);
    }
  }
  return [...groups.values()]
    .filter(
      (group) =>
        new Set(group.map((v) => v.source)).size > 1 &&
        new Set(group.map((v) => v.values)).size > 1,
    )
    .slice(0, 25);
}
