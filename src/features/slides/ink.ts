import { item, readDeck, type Deck } from './model';
export type Point = { x: number; y: number };
export interface Stroke {
  color: string;
  width: number;
  points: Point[];
}
export type Ink = Record<string, Stroke[]>;
const emptyStrokes: Stroke[] = [];
export const strokesFor = (ink: Ink, id: string): Stroke[] =>
  Array.isArray(ink[id]) ? ink[id] : emptyStrokes;
export function readInk(text: string): Ink {
  if (text.length > 2_000_000) throw new Error('Ink draft exceeds 2 MB.');
  const ink = JSON.parse(text) as Ink;
  if (!ink || typeof ink !== 'object' || Array.isArray(ink) || Object.keys(ink).length > 100)
    throw new Error('Invalid ink draft.');
  let count = 0;
  for (const strokes of Object.values(ink)) {
    if (!Array.isArray(strokes) || strokes.length > 500) throw new Error('Too many ink strokes.');
    for (const s of strokes) {
      if (
        !s ||
        !/^#[\da-f]{6}$/i.test(s.color) ||
        !Number.isFinite(s.width) ||
        s.width < 2 ||
        s.width > 24 ||
        !Array.isArray(s.points) ||
        !s.points.length ||
        s.points.length > 2000 ||
        s.points.some(
          (p) =>
            !p ||
            !Number.isFinite(p.x) ||
            !Number.isFinite(p.y) ||
            p.x < 0 ||
            p.x > 1280 ||
            p.y < 0 ||
            p.y > 720,
        )
      )
        throw new Error('Invalid ink stroke.');
      count += s.points.length;
    }
  }
  if (count > 25000)
    throw new Error('Ink draft is full. Save an annotated copy and clear some ink.');
  return ink;
}
export function drawInk(ctx: CanvasRenderingContext2D, strokes: Stroke[]) {
  ctx.clearRect(0, 0, 1280, 720);
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const s of strokes) {
    ctx.strokeStyle = ctx.fillStyle = s.color;
    ctx.lineWidth = s.width;
    ctx.beginPath();
    ctx.moveTo(s.points[0].x, s.points[0].y);
    for (const p of s.points.slice(1)) ctx.lineTo(p.x, p.y);
    if (s.points.length === 1) {
      ctx.arc(s.points[0].x, s.points[0].y, s.width / 2, 0, 2 * Math.PI);
      ctx.fill();
    } else ctx.stroke();
  }
}
export function hitsStroke(s: Stroke, p: Point) {
  return s.points.some((b, i) => {
    const a = s.points[Math.max(0, i - 1)],
      dx = b.x - a.x,
      dy = b.y - a.y;
    const t = Math.max(
      0,
      Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)),
    );
    return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy) <= 12 + s.width / 2;
  });
}
export function inkCopy(deck: Deck, ink: Ink, render: (strokes: Stroke[]) => string): Deck {
  const copy = {
    ...deck,
    id: crypto.randomUUID(),
    name: deck.name + ' annotated',
    slides: deck.slides.map((s) => {
      const strokes = strokesFor(ink, s.id);
      if (!strokes.length) return s;
      return {
        ...s,
        items: [
          ...s.items,
          {
            ...item('image'),
            src: render(strokes),
            text: 'Presentation ink',
            x: 0,
            y: 0,
            width: 1280,
            height: 720,
          },
        ],
      };
    }),
  };
  return readDeck(JSON.stringify(copy));
}
