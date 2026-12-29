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

// Image Do draws into a unit square. Preserve the surrounding CTM and clip.
export function drawTransform(
  stream: string,
  line: number,
  t: Extract<import('./studioTypes').Replacement, { kind: 'transform' }>,
) {
  const lines = stream.split(/\r?\n/);
  if (
    !/^\/[\w-]+\s+Do$/.test(lines[line]?.trim() ?? '') ||
    ![t.scale, t.x, t.y].every(Number.isFinite) ||
    t.scale < 1 ||
    t.scale > 500 ||
    Math.abs(t.x) > 200 ||
    Math.abs(t.y) > 200 ||
    ![0, 90, 180, 270].includes(t.rotation)
  )
    throw Error('Invalid image placement.');
  const angle = (t.rotation * Math.PI) / 180,
    s = t.scale / 100;
  const a = s * Math.round(Math.cos(angle)),
    b = s * Math.round(Math.sin(angle));
  const matrix = [a, b, -b, a, 0.5 + t.x / 100 - (a - b) / 2, 0.5 + t.y / 100 - (b + a) / 2];
  lines[line] = ['q', matrix.map((n) => +n.toFixed(6)).join(' ') + ' cm', lines[line], 'Q'].join(
    '\n',
  );
  return lines.join('\n');
}
