import type { Item } from '../model';
export const fonts = [
  'Arial',
  'Manrope',
  'Georgia',
  'Verdana',
  'Tahoma',
  'Times New Roman',
  'Courier New',
  'sans-serif',
  'serif',
  'monospace',
];
export function listText(text: string, ordered: boolean) {
  const lines = text.split('\n'),
    pattern = ordered ? /^\d+\. / : /^• /;
  const off = lines.every((l) => pattern.test(l));
  return lines
    .map((l, i) => (off ? '' : ordered ? i + 1 + '. ' : '• ') + l.replace(/^(?:• |\d+\. )/, ''))
    .join('\n');
}
export function look(o: Item) {
  const {
    bold,
    italic,
    underline,
    strike,
    align,
    vertical,
    face,
    fontSize,
    tracking,
    leading,
    fill,
    color,
    transparent,
    shadow,
  } = o;
  return {
    bold,
    italic,
    underline,
    strike,
    align,
    vertical,
    face,
    fontSize,
    tracking,
    leading,
    fill,
    color,
    transparent,
    shadow,
  };
}
