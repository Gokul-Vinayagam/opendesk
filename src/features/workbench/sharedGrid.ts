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

export function pasteBlock(rows: string[][], raw: string, row: number, col: number) {
  if (raw.length > 50000) throw Error('Paste up to 50,000 characters.');
  const cells = rowsOf(raw.replace(/\r\n?/g, '\n').replace(/\n$/, ''));
  if (
    row + cells.length > 100 ||
    cells.some((r) => col + r.length > 16 || r.some((v) => v.length > 2000))
  )
    throw Error('Paste within 100 rows and 16 columns, with up to 2,000 characters per cell.');
  const out = rows.map((r) => r.slice());
  cells.forEach((values, i) => {
    const target = (out[i + row] ??= []);
    while (target.length < col) target.push('');
    values.forEach((v, j) => {
      target[col + j] = v;
    });
  });
  if (out.map((r) => r.join('\t')).join('\n').length > 50000)
    throw Error('The shared draft would exceed 50,000 characters.');
  return out;
}

export function filterRows(
  rows: string[][],
  column: number,
  query: string,
  header: boolean,
  order: number,
  mode = 'contains',
) {
  const key = query.trim().normalize().toLowerCase(),
    read = (r: string[]) => r[column] ?? '';
  const matches = rows.slice(Number(header)).filter((r) => {
    const cell = read(r).normalize().toLowerCase();
    if (mode === 'blank') return !cell.trim();
    if (mode === 'equal') return cell.trim() === key;
    if (mode === 'exclude') return !cell.includes(key);
    if (mode === 'above' || mode === 'below') {
      const n = Number(cell),
        target = Number(key);
      return (
        !!cell.trim() &&
        !!key &&
        Number.isFinite(n) &&
        Number.isFinite(target) &&
        (mode === 'above' ? n > target : n < target)
      );
    }
    return cell.includes(key);
  });
  if (order) {
    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
    matches.sort((a, b) => order * collator.compare(read(a), read(b)));
  }
  return header && rows.length ? [rows[0], ...matches] : matches;
}

// filterRows preserves the row references. Equal-looking rows remain distinct
// even when the user sorts a filtered view before editing or removing one.
export function applyVisibleRows(
  rows: string[][],
  subset: string[][],
  changes: ReadonlyMap<number, string[] | undefined>,
) {
  const edits = new Map<string[], string[] | undefined>();
  const source = new Set(rows);
  if (source.size !== rows.length) throw Error('Refresh the shared table before applying changes.');
  for (const [index, after] of changes) {
    const original = subset[index];
    if (!source.has(original) || edits.has(original))
      throw Error('Rows changed. Preview corrections again.');
    edits.set(original, after);
  }
  const result: string[][] = [];
  for (const row of rows) {
    const next = edits.has(row) ? edits.get(row) : row;
    if (next) result.push(next);
  }
  return result;
}
