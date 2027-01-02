export function correctionList(raw: string, unicode: boolean) {
  const pairs = new Map<string, string>();
  if (!raw) return pairs;
  const lines = raw.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n');
  if (lines.length > 500 || raw.length > 50000)
    throw Error('Use at most 500 pairs and 50,000 characters.');
  for (const [i, line] of lines.entries()) {
    const cells = (unicode ? line.normalize() : line).split('\t');
    if (cells.length !== 2 || !cells[0] || cells.some((v) => v.length > 500))
      throw Error(
        'Check pair ' + (i + 1) + '. Use a nonempty key and two cells of up to 500 characters.',
      );
    if (pairs.has(cells[0])) throw Error('Duplicate original value at pair ' + (i + 1) + '.');
    pairs.set(cells[0], cells[1]);
  }
  return pairs;
}
