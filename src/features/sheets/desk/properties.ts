import { position, rangeOf, type Sheet, type Cell } from '../model';
export const fonts = [
  'Calibri',
  'Arial',
  'Georgia',
  'Times New Roman',
  'Verdana',
  'Courier New',
  'Trebuchet MS',
  'Tahoma',
  'sans-serif',
  'monospace',
];
export interface Paper {
  size?: 'A4' | 'A3' | 'Letter' | 'Legal';
  margin?: number;
  scale?: number;
  header?: string;
  footer?: string;
  titles?: boolean;
  headings?: boolean;
  grid?: boolean;
  watermark?: string;
  breaks?: number[];
  background?: string;
}
export function safeLink(url: string) {
  try {
    return typeof url === 'string' && /^https?:\/\//i.test(url) && !!new URL(url).hostname;
  } catch {
    return false;
  }
}
export function extraCell(c: Cell) {
  const a = c.style;
  if (
    (a?.font !== undefined && !fonts.includes(a.font)) ||
    (a?.vertical !== undefined && !['top', 'center', 'bottom'].includes(a.vertical)) ||
    (a?.rotation !== undefined && (!Number.isInteger(a.rotation) || Math.abs(a.rotation) > 90)) ||
    (a?.indent !== undefined && (!Number.isInteger(a.indent) || a.indent < 0 || a.indent > 15)) ||
    (c.link !== undefined && !safeLink(c.link)) ||
    (c.picture !== undefined &&
      (typeof c.picture !== 'string' ||
        !/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(c.picture))) ||
    [c.unlocked, a?.strike].some((x) => x !== undefined && typeof x !== 'boolean')
  )
    throw Error('Invalid cell properties.');
}
export function extraSheet(s: Sheet) {
  const p = s.paper;
  if (
    s.attachments !== undefined &&
    (!Array.isArray(s.attachments) ||
      s.attachments.some((x) => typeof x?.name !== 'string' || typeof x?.id !== 'string'))
  )
    throw Error('Invalid attachment.');
  if (s.groups !== undefined) {
    if (!Array.isArray(s.groups)) throw Error('Invalid groups.');
    for (const g of s.groups) {
      rangeOf(g.range);
      if (typeof g.hidden !== 'boolean') throw Error('Invalid group.');
    }
  }
  if (p === undefined) return;
  if (
    !p ||
    typeof p !== 'object' ||
    !['A4', 'A3', 'Letter', 'Legal'].includes(p.size ?? 'A4') ||
    ![10, 15, 20, 25, 30].includes(p.margin ?? 15) ||
    ![50, 75, 90, 100, 110, 125, 150, 200].includes(p.scale ?? 100) ||
    [p.header, p.footer, p.watermark].some(
      (x) => x !== undefined && (typeof x !== 'string' || x.length > 200),
    ) ||
    (p.background !== undefined && !/^#[a-f0-9]{6}$/i.test(p.background)) ||
    (p.breaks !== undefined &&
      (!Array.isArray(p.breaks) ||
        p.breaks.some((n) => !Number.isInteger(n) || n < 1 || n > 50000)))
  )
    throw Error('Invalid print settings.');
}
export function editable(s: Sheet, key: string) {
  return !s.pivot && (!s.protected || !!s.cells[key]?.unlocked);
}
export function within(key: string, range: string) {
  const { r, c } = position(key),
    { s, e } = rangeOf(range);
  return r >= s.r && r <= e.r && c >= s.c && c <= e.c;
}
