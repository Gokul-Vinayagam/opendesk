import { fitRotated } from './fit';
import type { Slide } from './model';
export function arrangeSlide(s: Slide, columns: number, preserve = false): Slide {
  if (
    columns < 1 ||
    columns > 4 ||
    !Number.isInteger(columns) ||
    s.items.length < 2 ||
    s.items.length > 12
  )
    return s;
  const count = Math.min(s.items.length, columns);
  const w = (1184 - 24 * (count - 1)) / count;
  const rows = Math.ceil(s.items.length / count);
  const h = (624 - 24 * (rows - 1)) / rows;
  if (h < 60) return s;
  const result = {
    ...s,
    items: s.items.map((o, i) => {
      const row = Math.floor(i / count);
      const offset = (Math.max(0, count - (s.items.length - row * count)) * (w + 24)) / 2;
      const scale = Math.min(w / o.width, h / o.height);
      const sized = preserve
        ? fitRotated(o, w, h)
        : o.kind === 'text'
          ? { width: w, height: h }
          : {
              width: w <= o.width * scale ? w : o.width * scale,
              height: Math.min(h, o.height * scale),
            };
      if (sized.width < 10 || sized.height < 10) return o;
      const size = Math.max(
        10,
        Math.min(
          o.fontSize,
          Math.floor(Math.sqrt((sized.width * sized.height) / Math.max(1, o.text.length))),
        ),
      );
      return {
        ...o,
        ...sized,
        x: 48 + offset + (i % count) * (w + 24) + (w - sized.width) / 2,
        y: 48 + row * (h + 24) + (h - sized.height) / 2,
        rotation: preserve ? o.rotation : 0,
        ...(o.kind === 'text'
          ? {
              align: 'center' as const,
              vertical: 'middle' as const,
              fontSize: size,
              ...(o.runs && size < o.fontSize
                ? {
                    runs: o.runs.map((run) =>
                      run.size
                        ? { ...run, size: Math.max(8, (run.size * size) / o.fontSize) }
                        : run,
                    ),
                  }
                : {}),
            }
          : {}),
      };
    }),
  };
  return result.items.some((o, i) => o === s.items[i]) ? s : result;
}

export function bestGrid(slide: Slide) {
  let best = slide,
    score = -Infinity;
  for (let cols = 1; cols <= Math.min(4, slide.items.length); cols++) {
    const next = arrangeSlide(slide, cols, true);
    if (next === slide) continue;
    const ratios = next.items.map((item, i) => item.width / slide.items[i].width);
    const value = Math.min(...ratios) + (0.15 * ratios.reduce((s, n) => s + n, 0)) / ratios.length;
    if (value > score) {
      best = next;
      score = value;
    }
  }
  return best;
}
