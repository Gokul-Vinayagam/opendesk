import type { OcrPage } from './types';
// Vote for vertical whitespace inside rows, normalizing each scan to percent.
export function inferCuts(pages: Pick<OcrPage, 'lines' | 'width'>[], spacing: number) {
  const votes = new Uint32Array(201),
    ink = new Uint32Array(201);
  let n = 0,
    words = 0;
  for (const page of pages) {
    const w = page.width;
    if (!w || !page.lines?.length)
      throw Error('Recognize the selected pages before suggesting columns.');
    const boxes = page.lines.flatMap((l) =>
      l.original === l.text && l.words.length ? l.words.map((v) => v.box) : [l.box],
    );
    words += boxes.length;
    if (words > 100000) throw Error('Select fewer pages to suggest columns.');
    const middle = (b: (typeof boxes)[number]) => (b.y0 + b.y1) / 2;
    boxes.sort((a, b) => middle(a) - middle(b));
    const heights = boxes.map((b) => b.y1 - b.y0).sort((a, b) => a - b);
    const height = Math.max(2, heights[Math.floor(heights.length / 2)]);
    for (let i = 0; i < boxes.length;) {
      let j = i + 1;
      while (j < boxes.length && middle(boxes[j]) - middle(boxes[i]) < height * 0.6) j++;
      const row = boxes.slice(i, j).sort((a, b) => a.x0 - b.x0);
      i = j;
      if (!row.some((b, k) => k && b.x0 - row[k - 1].x1 > height * spacing)) continue;
      n++;
      let edge = -1;
      for (const b of row) {
        const a = Math.max(0, Math.floor((200 * b.x0) / w)),
          z = Math.min(200, Math.ceil((200 * b.x1) / w));
        if (edge >= 0 && ((a - edge) * w) / 200 > spacing * height)
          for (let x = edge + 1; x < Math.min(a, 200); x++) votes[x]++;
        for (let x = a; x <= z; x++) ink[x]++;
        edge = Math.max(edge, z);
      }
    }
  }
  const cuts: number[] = [];
  const valid = (i: number) => votes[i] >= Math.max(2, Math.ceil(n * 0.45)) && ink[i] <= n * 0.12;
  for (let x = 1; x < 200;) {
    if (!valid(x)) {
      x++;
      continue;
    }
    let end = x;
    while (end < 199 && valid(end + 1)) end++;
    if (end > x) cuts.push((x + end) / 4);
    x = end + 1;
  }
  if (!cuts.length || cuts.length > 79)
    throw Error('No consistent column gaps found. Adjust spacing or set boundaries manually.');
  return cuts;
}
