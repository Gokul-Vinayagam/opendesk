export function reviewedNotes(original: string[][], incoming: string[][]) {
  const source = new Map(original.slice(1).map((row) => [row[0], row]));
  const notes = new Map<string, string>();
  for (const row of incoming.slice(1)) {
    const old = source.get(row[0]);
    if (
      !old ||
      row.length !== 5 ||
      old.slice(0, 4).some((v, i) => row[i] !== v) ||
      notes.has(row[0])
    )
      throw Error(
        'Keep the original reference, file, sentence and passage. Only notes can change.',
      );
    if (row[4].length > 500 || /[\t\r\n]/.test(row[4]))
      throw Error('Use single-line notes of up to 500 characters.');
    notes.set(row[0], row[4]);
  }
  if (notes.size !== source.size) throw Error('Keep every selected reference when applying notes.');
  return notes;
}
