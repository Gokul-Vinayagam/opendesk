export function orderPages(pages: number[], side: string, reverse: boolean) {
  const selected = pages.filter((n) => side === 'all' || n % 2 === (side === 'odd' ? 1 : 0));
  return reverse ? selected.reverse() : selected;
}

export function printSheets(pages: number[], perSheet: number, width: number, height: number) {
  if (![1, 2, 4].includes(perSheet)) throw Error('Choose 1, 2 or 4 pages per sheet.');
  const two = perSheet === 2;
  const columns = perSheet === 1 ? 1 : two && width > height ? 1 : 2;
  const rows = perSheet / columns;
  const sheets = Array.from({ length: Math.ceil(pages.length / perSheet) }, (_, i) =>
    pages.slice(i * perSheet, (i + 1) * perSheet),
  );
  return { sheets, columns, rows, width: two ? height : width, height: two ? width : height };
}
