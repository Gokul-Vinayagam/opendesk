export function orderPages(pages: number[], side: string, reverse: boolean) {
  const selected = pages.filter((n) => side === 'all' || n % 2 === (side === 'odd' ? 1 : 0));
  return reverse ? selected.reverse() : selected;
}
