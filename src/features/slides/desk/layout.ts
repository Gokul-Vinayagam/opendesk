import { item, slide, type Slide } from '../model';
export function titlePage(title: string, subtitle: string) {
  const a = slide();
  return {
    ...a,
    name: title.slice(0, 80),
    background: '#112d3a',
    items: [
      { ...item('rect'), x: 90, y: 129, width: 94, height: 12, fill: '#69e6c6' },
      {
        ...item(),
        text: title,
        width: 1100,
        x: 88,
        y: 177,
        height: 285,
        bold: true,
        fontSize: title.length > 58 ? 51 : 67,
        transparent: true,
        color: '#ffffff',
      },
      {
        ...item(),
        text: subtitle,
        width: 1100,
        x: 90,
        y: 484,
        height: 160,
        fontSize: 31,
        transparent: true,
        color: '#aaf0d7',
      },
    ],
  };
}
export const layouts = [
  'Title slide',
  'Title and body',
  'Two columns',
  'Side title',
  'Section title',
];
export function arrange(s: Slide, layout: string) {
  const text = s.items.filter((i) => i.kind === 'text');
  const side = layout === 'Side title',
    split = layout === 'Two columns',
    cover = layout === 'Title slide' || layout === 'Section title';
  const number = Math.max(split ? 3 : cover && layout === 'Section title' ? 1 : 2, text.length);
  const rows = Math.ceil((number - 1) / (split ? 2 : 1));
  const rowH = Math.floor((side ? 570 : cover ? 240 : 470) / Math.max(1, rows));
  if (rowH < 32) throw Error('Too many objects for this layout. Split the slide first.');
  const nodes = Array.from({ length: number }, (_, i) => {
    const o = text[i] ?? {
      ...item(),
      transparent: true,
      text: i ? 'Your text' : 'Title',
      color: text[0]?.color ?? '#202824',
    };
    if (i === 0)
      return {
        ...o,
        x: 75,
        y: side || cover ? 172 : 42,
        width: side ? 410 : 1130,
        height: side ? 365 : cover ? 198 : 140,
        align: cover ? ('center' as const) : ('left' as const),
        bold: true,
        fontSize: cover ? 58 : 46,
      };
    return {
      ...o,
      x: side ? 525 : split ? 75 + 575 * ((i - 1) % 2) : 75,
      y: (side ? 75 : cover ? 404 : 191) + Math.floor((i - 1) / (split ? 2 : 1)) * rowH,
      width: side ? 675 : split ? 550 : 1130,
      height: rowH - 10,
      align: cover ? ('center' as const) : ('left' as const),
      fontSize: Math.min(32, rowH - 12),
    };
  });
  return { ...s, items: [...s.items.filter((o) => o.kind !== 'text'), ...nodes] };
}
