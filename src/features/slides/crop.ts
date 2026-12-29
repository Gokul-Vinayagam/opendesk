import type { Slide } from './model';
export interface PictureFlip {
  flipH?: boolean;
  flipV?: boolean;
}
export function validFlips(o: PictureFlip & { kind: string }) {
  return [o.flipH, o.flipV].every(
    (v) => v === undefined || (o.kind === 'image' && typeof v === 'boolean'),
  );
}
export const sides = ['l', 't', 'r', 'b'] as const;
export type Crop = Record<(typeof sides)[number], number>;
export const emptyCrop: Crop = { l: 0, t: 0, r: 0, b: 0 };
// DrawingML uses thousandths of a percent. Keep these integers until rendering.
export function validCrop(c: Crop) {
  return (
    !!c &&
    sides.every((k) => Number.isInteger(c[k]) && c[k] >= 0) &&
    c.l + c.r <= 99000 &&
    c.t + c.b <= 99000
  );
}
export function parseCrop(el: Element) {
  const crop = { ...emptyCrop };
  for (const k of sides) {
    const raw = el.getAttribute(k) ?? '0';
    crop[k] = raw.endsWith('%') ? Math.round(Number(raw.slice(0, -1)) * 1000) : Number(raw);
  }
  return crop;
}
export function cropStyle(c?: Crop) {
  if (!c) return;
  const w = 100000 - c.l - c.r,
    h = 100000 - c.t - c.b;
  return {
    position: 'absolute' as const,
    maxWidth: 'none',
    maxHeight: 'none',
    width: 10000000 / w + '%',
    height: 10000000 / h + '%',
    left: (-100 * c.l) / w + '%',
    top: (-100 * c.t) / h + '%',
  };
}
export function applyCrops(source: string, slide: Slide) {
  const crops = slide.items.filter((o) => o.kind === 'image').map((o) => o.crop);
  if (!crops.some(Boolean)) return source;
  const pending = new Set(crops.flatMap((c, i) => (c ? [i] : [])));
  const result = source.replace(/<p:pic>[\s\S]*?<\/p:pic>/g, (part) => {
    const id = part.match(/<p:cNvPr\b[^>]*\bname="OpenDeskPicture(\d+)"/)?.[1];
    if (!id) return part;
    const index = Number(id),
      c = crops[index];
    if (!c || !pending.has(index) || !part.includes('</a:blip>')) return part;
    pending.delete(index);
    const attrs = sides.map((k) => k + '="' + c[k] + '"').join(' ');
    return part.replace('</a:blip>', '</a:blip><a:srcRect ' + attrs + '/>');
  });
  if (pending.size) throw Error('Unable to preserve picture crops. Save a native copy.');
  return result;
}

export function fillFrame(ratio: number, frame: number) {
  if (!(ratio > 0 && frame > 0 && Number.isFinite(ratio + frame))) return;
  const inset = Math.round(50000 * (1 - Math.min(frame / ratio, ratio / frame)));
  if (inset > 49500) return;
  const horizontal = ratio > frame ? inset : 0,
    vertical = ratio < frame ? inset : 0;
  return { l: horizontal, r: horizontal, t: vertical, b: vertical };
}
