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
  keep: PageSlice[] = [],
  limit = 150,
): PageSlice[] {
  const pages: PageSlice[] = [];
  if (!(available > 0)) throw Error('Increase the printable area.');
  const sorted = boundaries.filter(Number.isFinite).sort((a, b) => a - b);
  const stops = [...breaks].sort((a, b) => a - b);
  const spans = keep.filter((b) => b.end - b.start < available).sort((a, b) => a.start - b.start);
  let start = 0,
    stopIndex = 0,
    first = 0;
  while (start < height - 0.5) {
    let end = Math.min(height, start + available);
    while (stops[stopIndex] <= start + 1) stopIndex++;
    const forced = stops[stopIndex] < end ? stops[stopIndex] : undefined;
    if (forced) end = forced;
    else if (end < height) {
      while (first < spans.length && spans[first].end <= start) first++;
      const nearby: PageSlice[] = [];
      for (let j = first; j < spans.length && spans[j].start < end; j++)
        if (spans[j].end > start) nearby.push(spans[j]);
      let hi = sorted.length,
        lo = 0;
      while (lo < hi) {
        const m = (hi + lo) >>> 1;
        if (sorted[m] <= end) lo = m + 1;
        else hi = m;
      }
      let fallback = end;
      for (let i = lo - 1; i >= 0 && sorted[i] > start + 1; i--) {
        const y = sorted[i];
        if (i === lo - 1) fallback = y;
        if (!nearby.some((b) => y > b.start + 0.1 && y < b.end - 0.1)) {
          fallback = y;
          break;
        }
      }
      end = fallback;
    }
    pages.push({ start, end });
    start = end;
    if (pages.length > limit)
      throw new Error(
        'This view is limited to ' +
          limit +
          ' pages per document. Split a larger document into copies.',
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

export function printGroups(root: HTMLElement, lines: OcrLine[]): PageSlice[] {
  const origin = root.getBoundingClientRect().top;
  const groups: PageSlice[] = lines.map((l) => ({ start: l.box.y0, end: l.box.y1 }));
  for (const el of root.querySelectorAll(
    'h1,h2,h3,h4,h5,h6,tr,img,p,li,blockquote,pre,figure,figcaption',
  )) {
    const b = el.getBoundingClientRect(),
      start = b.top - origin,
      end = b.bottom - origin;
    if (el.matches('p,li,blockquote,pre')) {
      const style = getComputedStyle(el);
      const h = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2;
      if (end - start <= h * 3.2 || style.breakInside === 'avoid') groups.push({ start, end });
      if (h > 0)
        groups.push(
          {
            start,
            end: Math.min(end, start + h * Math.max(1.6, (Number(style.orphans) || 2) - 0.35)),
          },
          {
            start: Math.max(start, end - h * Math.max(1.6, (Number(style.widows) || 2) - 0.35)),
            end,
          },
        );
    } else {
      const next = el.matches('h1,h2,h3,h4,h5,h6,img') ? el.nextElementSibling : null;
      groups.push({
        start,
        end: next
          ? Math.max(
              end,
              next.getBoundingClientRect().top -
                origin +
                Math.min(
                  next.getBoundingClientRect().height,
                  (parseFloat(getComputedStyle(next).lineHeight) || 20) * 1.65,
                ),
            )
          : end,
      });
    }
  }
  return groups;
}
export function pageSelection(input: string, total: number) {
  if (!input.trim()) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set<number>();
  for (const chunk of input.split(',')) {
    const match = /^\s*(\d+)(?:\s*-\s*(\d+))?\s*$/.exec(chunk);
    if (!match) return [];
    const a = Number(match[1]),
      b = Number(match[2] ?? a);
    if (a < 1 || b > total || a > b) return [];
    for (let i = a; i <= b; i++) pages.add(i);
  }
  return [...pages];
}
