import type { OcrLine } from '../ocr/types';
export interface PageSlice {
  start: number;
  end: number;
}
export function pageSlices(
  height: number,
  available: number,
  boundaries: number[],
  breaks: number[],
): PageSlice[] {
  const pages: PageSlice[] = [];
  let start = 0;
  while (start < height - 0.5) {
    let end = Math.min(height, start + available);
    const forced = breaks.find((y) => y > start + 1 && y < end);
    if (forced) end = forced;
    else if (end < height) {
      const safe = boundaries.filter((y) => y > start + available * 0.25 && y <= end);
      if (safe.length) end = Math.max(...safe);
    }
    pages.push({ start, end });
    start = end;
    if (pages.length > 50)
      throw new Error(
        'PDF/print export is limited to 50 pages per document. Split a larger document into copies.',
      );
  }
  return pages.length ? pages : [{ start: 0, end: 1 }];
}
export function positionedText(element: HTMLElement): OcrLine[] {
  const root = element.getBoundingClientRect();
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const lines: OcrLine[] = [];
  let node: Node | null;
  while ((node = walker.nextNode())) {
    if (node.parentElement?.closest('[data-page-break],[data-section-break]')) continue;
    const value = node.textContent ?? '';
    for (const match of value.matchAll(/\S+/gu)) {
      const range = document.createRange();
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const r = range.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const box = {
        x0: r.left - root.left,
        y0: r.top - root.top,
        x1: r.right - root.left,
        y1: r.bottom - root.top,
      };
      const last = lines[lines.length - 1];
      if (
        last &&
        Math.abs(last.box.y0 - box.y0) < 2 &&
        box.x0 >= last.box.x1 - 1 &&
        box.x0 - last.box.x1 < 40
      ) {
        last.text += ' ' + match[0];
        last.original = last.text;
        last.box.x1 = box.x1;
        last.box.y1 = Math.max(last.box.y1, box.y1);
      } else
        lines.push({
          text: match[0],
          original: match[0],
          box,
          confidence: 100,
          words: [],
          block: 0,
          paragraph: 0,
        });
    }
  }
  return lines;
}
