export function rowsOf(text: string) {
  return text.split('\n').map((row) => row.split('\t'));
}
export async function saveGrid(rows: string[][], slides: boolean) {
  if (!rows.some((r) => r.some((v) => v.trim()))) throw Error('Enter some data first.');
  if (slides) {
    const { deck, slide, item, saveDeck, readDeck } = await import('../slides/model');
    const d = deck('Shared outline');
    d.slides = rows
      .filter((r) => r.some((v) => v.trim()))
      .map(([heading, ...body], index) => {
        const title = heading.trim() || 'Slide ' + (index + 1);
        const content = body.filter(Boolean).join('\n');
        return {
          ...slide(),
          name: title.slice(0, 80),
          items: [
            {
              ...item(),
              x: 84,
              y: 80,
              width: 1112,
              height: 130,
              text: title,
              fontSize: title.length > 48 ? 36 : 54,
              bold: true,
              color: '#143753',
            },
            {
              ...item(),
              x: 84,
              y: 236,
              width: 1112,
              height: 410,
              text: content,
              color: '#22495e',
              fontSize: content.length > 280 ? 24 : 32,
            },
          ],
        };
      });
    return saveDeck(readDeck(JSON.stringify(d)));
  }
  const { saveBook } = await import('../sheets/model');
  return saveBook(await gridBook(rows, false));
}
export async function gridBook(rows: string[][], formulas: boolean) {
  const { blankBook, address } = await import('../sheets/model');
  const b = blankBook('Shared table');
  rows.forEach((r, i) =>
    r.forEach((input, j) => {
      if (input)
        b.sheets[0].cells[address(i, j)] = {
          input:
            input.startsWith("'") || (!formulas && input.startsWith('=')) ? "'" + input : input,
          ...(i === 0 ? { style: { bold: true, background: '#dceee4' } } : {}),
        };
    }),
  );
  b.sheets[0].freeze = 1;
  return b;
}
