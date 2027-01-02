import type { OcrLine } from '../../ocr/types';
import type { Review } from './plan';

// Re-recognition can insert a line anywhere on the page. Only accept unique
// exact matches of the original reading and its physical location.
function index(lines: OcrLine[]) {
  const map = new Map<string, number>();
  lines.forEach((line, i) => {
    if (!line.box || typeof line.original !== 'string' || typeof line.text !== 'string') return;
    const { x0, y0, x1, y1 } = line.box;
    const key = JSON.stringify([line.original, x0, y0, x1, y1]);
    map.set(key, map.has(key) ? -1 : i);
  });
  return map;
}
export function scanLines(r: Review, number: number, left: OcrLine[], right: OcrLine[]) {
  const targets = index(right);
  for (const [key, i] of index(left)) {
    const j = targets.get(key);
    if (i < 0 || j === undefined || j < 0) continue;
    const line = left[i],
      alt = right[j];
    if (
      line.text !== alt.text &&
      r.add('Page ' + number + ' · Line ' + (i + 1), line.text, alt.text)
    ) {
      line.text = alt.text;
      delete line.verified;
    }
  }
}
