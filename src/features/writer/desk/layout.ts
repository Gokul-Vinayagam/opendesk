import type { PageSetup } from '../model';
import { numberStyle, type NumberStyle } from '../../../lib/numbering';
export type Design = {
  numbering?: NumberStyle;
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
  columns?: number;
  direction?: 'ltr' | 'rtl';
  background?: string;
  accent?: string;
  watermark?: string;
  border?: boolean;
  lines?: boolean;
  grid?: boolean;
  separator?: boolean;
  start?: number;
};
export function paperDesign(setup: PageSetup) {
  const d = setup.design ?? {};
  const dimension = (n?: number) =>
    Number.isFinite(n) && n! >= 10 && n! <= 40 ? n! : setup.margin;
  const color = (value: string | undefined, fallback: string) =>
    value && /^#[a-f0-9]{6}$/i.test(value) ? value : fallback;
  return {
    top: dimension(d.top),
    left: dimension(d.left),
    bottom: dimension(d.bottom),
    right: dimension(d.right),
    columns: d.columns === 3 ? 3 : d.columns === 2 ? 2 : 1,
    direction: d.direction === 'rtl' ? ('rtl' as const) : ('ltr' as const),
    background: color(d.background, '#ffffff'),
    accent: color(d.accent, '#245493'),
    watermark: typeof d.watermark === 'string' ? d.watermark.slice(0, 60) : '',
    border: !!d.border,
    lines: !!d.lines,
    grid: !!d.grid,
    separator: d.separator !== false,
    numbering: numberStyle(d.numbering),
    start: Number.isInteger(d.start) && d.start! > 0 && d.start! <= 9999 ? d.start! : 1,
  };
}
export function surface(s: PageSetup) {
  const d = paperDesign(s);
  return {
    '--wd-accent': d.accent,
    '--wd-columns': d.columns,
    '--wd-gap': '8mm',
    direction: d.direction,
    backgroundColor: d.background,
  };
}
