import type { FileInfo } from '../../lib/storage';
export type SourceResult = { file: FileInfo; result: string };
export async function exportResearch(rows: SourceResult[], format: 'Writer' | 'Sheets' | 'Slides') {
  if (!rows.length || rows.length > 10 || rows.reduce((n, r) => n + r.result.length, 0) > 200000)
    throw Error('Choose 1–10 sources with up to 200,000 result characters.');
  const name = 'Research notes';
  if (format === 'Writer') {
    const { saveWriter, defaultSetup, paragraph } = await import('../writer/model');
    const heading = (s: string, level: number) => ({
      ...paragraph(s),
      type: 'heading',
      attrs: { level },
    });
    const content = [
      heading(name, 1),
      ...rows.flatMap((r) => [
        heading(r.file.name, 2),
        ...r.result.split('\n').map((line) => paragraph(line)),
      ]),
    ];
    return saveWriter({
      version: 1,
      id: crypto.randomUUID(),
      name,
      setup: { ...defaultSetup, totalPages: true },
      body: { type: 'doc', content },
    });
  }
  if (format === 'Sheets') {
    const { blankBook, address, saveBook } = await import('../sheets/model');
    const b = blankBook(name),
      sheet = b.sheets[0];
    const table = [
      ['Source', 'Sentence', 'Result'],
      ...rows.flatMap(({ file, result }) =>
        result
          .split('\n')
          .filter(Boolean)
          .map((line) => {
            const match = line.match(/^\[(\d+)\] (.*)$/);
            return [file.name, match?.[1] ?? '', match?.[2] ?? line];
          }),
      ),
    ];
    if (table.length > 50000) throw Error('Narrow the search to under 50,000 rows.');
    sheet.freeze = 1;
    sheet.widths = { '0': 220, '1': 100, '2': 480 };
    sheet.rows = Math.max(sheet.rows, table.length);
    table.forEach((row, i) =>
      row.forEach((value, j) => {
        if (value.length > 32767) throw Error('One passage exceeds the cell limit. Try Writer.');
        sheet.cells[address(i, j)] = {
          input: /^[=']/.test(value) ? "'" + value : value,
          style: i === 0 ? { bold: true, background: '#ccebe1' } : { wrap: true },
        };
      }),
    );
    return saveBook(b);
  }
  const { deck, item, slide, saveDeck, readDeck } = await import('../slides/model');
  const d = deck(name);
  d.slides = rows.map(({ file, result }) => {
    if (result.length > 32767) throw Error('One source exceeds the slide notes limit. Try Writer.');
    const excerpt = result.replace(/\n+/g, ' ');
    return {
      ...slide(),
      name: file.name.slice(0, 80),
      notes: result,
      items: [
        {
          ...item(),
          x: 80,
          y: 75,
          width: 1120,
          height: 116,
          text: file.name.length > 85 ? file.name.slice(0, 84) + '…' : file.name,
          bold: true,
          color: '#125649',
          fontSize: 40,
        },
        {
          ...item(),
          x: 80,
          y: 220,
          width: 1120,
          height: 385,
          text: excerpt.length > 435 ? excerpt.slice(0, 434) + '…' : excerpt,
          fontSize: 28,
          color: '#172824',
        },
        {
          ...item(),
          x: 80,
          y: 635,
          width: 1120,
          height: 50,
          text: 'Research notes   /   See speaker notes for the full result',
          fontSize: 18,
          color: '#32594f',
        },
      ],
    };
  });
  return saveDeck(readDeck(JSON.stringify(d)));
}
