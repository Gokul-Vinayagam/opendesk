export type Match = {
  key: string;
  left?: string[];
  right?: string[];
  state: 'Changed' | 'Current only' | 'Incoming only' | 'Unchanged';
};
export type Decision = 'Current' | 'Incoming' | 'Omit';
function headingMap(left: string[], right: string[]) {
  const clean = (a: string[]) => a.map((s) => s.trim().normalize());
  const a = clean(left),
    b = clean(right);
  if (
    a.length !== b.length ||
    new Set(a).size !== a.length ||
    new Set(b).size !== b.length ||
    a.some((s) => !s || !b.includes(s))
  )
    throw Error('Include the same unique headings in both tables. Column order can differ.');
  return a.map((s) => b.indexOf(s));
}
export function matchTables(rows: string[][], header: number, key: number, raw: string) {
  if (raw.length > 500000 || !raw.trim())
    throw Error('Paste a second table up to 500,000 characters.');
  const source = raw
    .replace(/^\ufeff/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n$/, '')
    .split('\n');
  if (source.length > 8000 || rows.length > 8000)
    throw Error('Compare up to 8,000 rows in each table.');
  const width = rows[header]?.length;
  if (!width || width > 100 || key < 0 || key >= width)
    throw Error('Choose a key column in a table with up to 100 columns.');
  const incoming = source.map((line) => line.split('\t'));
  const order = header === 1 ? headingMap(rows[0], incoming[0]) : undefined;
  const map = new Map<string, Match>();
  let size = 0;
  for (const [side, list] of [
    ['Current', rows],
    ['Incoming', incoming],
  ] as const) {
    for (let i = header === 1 ? 1 : 0; i < list.length; i++) {
      const row = list[i];
      if (side === 'Current' && i < header) continue;
      size += row.length;
      if (size > 50000) throw Error('Choose fewer rows. Compare up to 50,000 cells in total.');
      const label = side + ' row ' + (i + 1);
      if (row.length !== width) throw Error(label + ' must have ' + width + ' columns.');
      const data = order && side === 'Incoming' ? order.map((c) => row[c]) : row;
      const id = data[key].trim().normalize();
      if (!id) throw Error(label + ' has an empty key.');
      const old = map.get(id);
      if (old && (side === 'Current' || old.right))
        throw Error(
          label + ' repeats a key. Pick a unique column or correct duplicate rows first.',
        );
      if (side === 'Current') map.set(id, { key: id, left: data, state: 'Current only' });
      else if (old) {
        old.right = data;
        old.state = data.every((v, c) => v === old.left?.[c]) ? 'Unchanged' : 'Changed';
      } else map.set(id, { key: id, right: data, state: 'Incoming only' });
    }
  }
  return [...map.values()];
}
export function mergeRows(matches: Match[], choices: Map<string, Decision>) {
  const data: string[][] = [];
  let pending = 0;
  for (const m of matches) {
    const decision = choices.get(m.key);
    if (decision === 'Omit') continue;
    if (!decision && m.state === 'Changed') {
      pending++;
      continue;
    }
    const values =
      decision === 'Incoming' ? m.right : decision === 'Current' ? m.left : (m.left ?? m.right);
    if (values) data.push(values);
    else pending++;
  }
  return { data, pending };
}
