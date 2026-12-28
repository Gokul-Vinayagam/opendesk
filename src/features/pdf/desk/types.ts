export const actions = [
  'Insert blank',
  'Import page',
  'Replace page',
  'Reverse pages',
  'Rotate left',
  'Rotate all',
  'Rotate range',
  'Delete range',
  'Extract pages',
  'Crop pages',
  'Page size',
  'Combine pages',
  'Split in half',
  'Collage',
  'Table of contents',
  'Page numbers',
  'Bates numbering',
  'Header and footer',
  'Watermark',
  'Delete watermark',
  'Background',
  'Link',
  'Add bookmark',
  'Insert table',
  'Attachment',
  'Audio',
  'Video',
  'Create field',
  'Edit field',
  'Flatten fields',
  'Sign with certificate',
] as const;
export type Action = (typeof actions)[number];
export type Request = {
  action: Action;
  pages: number[];
  index: number;
  text: string;
  value: string;
  kind: string;
  color: string;
  x: number;
  y: number;
  w: number;
  h: number;
  amount: number;
  file?: File;
  keyFile?: File;
};
export const defaults = (action: Action, index: number): Request => ({
  action,
  index,
  pages: [index],
  text: '',
  value: '',
  kind: '',
  color: action === 'Background' ? '#f0f5fb' : '#52607a',
  x: 10,
  y: 15,
  w: 35,
  h: 7,
  amount: action === 'Crop pages' ? 12 : 1,
});
export function range(input: string, count: number) {
  const set = new Set<number>();
  for (const chunk of input.split(',')) {
    const m = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(chunk);
    const a = Number(m?.[1]),
      b = Number(m?.[2] ?? a);
    if (!m || a < 1 || a > b || b > count) throw Error('Choose pages in range, for example 1-3,5.');
    for (let i = a; i <= b; i++) set.add(i - 1);
  }
  return [...set];
}
export const allPages = [
  'Reverse pages',
  'Rotate all',
  'Table of contents',
  'Edit field',
  'Flatten fields',
  'Attachment',
  'Audio',
  'Video',
];
export const single = [
  'Insert blank',
  'Import page',
  'Replace page',
  'Add bookmark',
  'Link',
  'Create field',
  'Insert table',
  'Sign with certificate',
];
export const box = ['Create field', 'Link', 'Insert table'];
export const fileActions = ['Import page', 'Replace page', 'Attachment', 'Audio', 'Video'];
export const needsText = [
  'Link',
  'Watermark',
  'Edit field',
  'Create field',
  'Add bookmark',
  'Insert table',
];
export const kinds: Record<string, string[]> = {
  'Edit field': ['Required', 'Optional', 'Read only', 'Editable'],
  'Create field': ['Text', 'Checkbox', 'Dropdown', 'Radio', 'Signature'],
  'Page size': ['A4', 'Letter', 'Legal', 'A3'],
  'Split in half': ['Left and right', 'Top and bottom'],
  'Rotate range': ['Right', 'Left', '180°'],
  'Rotate all': ['Right', 'Left', '180°'],
  'Combine pages': ['2 per sheet', '4 per sheet'],
  Collage: ['2 per sheet', '4 per sheet', '9 per sheet'],
};
