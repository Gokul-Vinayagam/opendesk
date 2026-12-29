import { textOperator } from './textOperator';
export function draws(source: string[]) {
  const uses: { index: number; line: number; key: string; isolated: boolean }[] = [];
  for (const [index, stream] of source.entries()) {
    for (const [line, raw] of stream.split(/\r?\n/).entries()) {
      const op = raw.trim();
      if (textOperator(op, []) !== undefined) continue;
      if (/[()<>]/.test(op)) throw Error('Unsupported image stream');
      for (const draw of op.matchAll(/(\/[A-Za-z0-9_-]+)\s+Do\b/g)) {
        uses.push({ index, line, key: draw[1], isolated: op === draw[0] });
      }
    }
  }
  return uses;
}
