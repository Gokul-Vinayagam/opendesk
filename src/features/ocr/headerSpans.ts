// Only propose spans over empty cells of a heading, with evidence of columns below.
export function headerSpans(rows: string[][], depth: number, sourcePage: boolean) {
  if (!Number.isInteger(depth) || depth < 1 || depth > 5 || rows.length <= depth) return [];
  const width = rows.reduce((w, r) => Math.max(w, r.length), 0);
  if (width > 80) return [];
  const used = Array.from({ length: width }, (_, i) =>
    rows.some((r, j) => j >= depth && !!r[i]?.trim()),
  );
  const out: { r: number; first: number; last: number }[] = [];
  for (let r = 0; r < depth; r++)
    for (let i = sourcePage ? 1 : 0; i < width - 1; i++) {
      if (!rows[r][i]?.trim() || !used[i]) continue;
      let end = i;
      while (end + 1 < width && used[end + 1] && !rows[r][end + 1]) end++;
      if (end > i) out.push({ r, first: i, last: end });
      i = end;
    }
  return out;
}

export function bodySpans(rows: string[][], depth: number, trace: boolean) {
  const column = trace ? 1 : 0;
  const out: { r: number; end: number; column: number }[] = [];
  const hasData = (row: string[]) => row.slice(column + 1).some((v) => v.trim());
  for (let r = depth; r < rows.length && out.length < 250; r++) {
    if (!rows[r][column]?.trim() || !hasData(rows[r])) continue;
    let end = r;
    while (end + 1 < rows.length) {
      const next = rows[end + 1];
      if (next[column] || !hasData(next) || (trace && next[0] !== rows[r][0])) break;
      end++;
    }
    if (end > r) out.push({ r, end, column });
    r = end;
  }
  return out;
}
