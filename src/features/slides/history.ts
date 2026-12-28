import type { Deck } from './model';
function cost(d: Deck) {
  return [...(d.master ?? []), ...d.slides.flatMap((s) => s.items)].reduce(
    (n, o) =>
      n +
      o.src.length +
      (o.poster?.length ?? 0) +
      o.text.length +
      (o.rows?.flat().reduce((n, c) => n + c.length, 0) ?? 0) +
      512,
    1024,
  );
}
// Keep at most 20 revisions and roughly 64 MB of UTF-16 payloads. Always retain the newest one.
export function boundedHistory(history: Deck[]): Deck[] {
  let remaining = 32_000_000,
    start = history.length;
  while (start > 0 && history.length - start < 20) {
    const size = cost(history[start - 1]);
    if (start < history.length && size > remaining) break;
    remaining -= size;
    start--;
  }
  return history.slice(start);
}
