import type { Item } from './model';
export function fitRotated(o: Item, w: number, h: number) {
  const a = (o.rotation * Math.PI) / 180,
    c = Math.abs(Math.cos(a)),
    s = Math.abs(Math.sin(a));
  const scale = Math.min(
    w / (c * o.width + s * o.height),
    h / (s * o.width + c * o.height),
    w / o.width,
    h / o.height,
  );
  return { width: o.width * scale, height: o.height * scale };
}
