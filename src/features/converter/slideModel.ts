export interface SlideItem {
  runs?: import('./richText').Run[];
  animation?: import('../slides/model').Item['animation'];
  kind: 'text' | 'image' | 'rect' | 'ellipse' | 'table' | 'chart' | 'audio' | 'video';
  poster?: string;
  rows?: string[][];
  chartKind?: 'column' | 'line' | 'pie';
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
  src?: string;
  flipH?: boolean;
  flipV?: boolean;
  crop?: import('../slides/crop').Crop;
  face?: string;
  vertical?: 'top' | 'middle' | 'bottom';
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  link?: string;
  shape?: import('../slides/desk/shapes').Geometry;
  targetIndex?: number;
  leading?: number;
  tracking?: number;
  transparent?: boolean;
  fontSize?: number;
  rotation?: number;
  bold?: boolean;
  align?: 'left' | 'center' | 'right';
  color?: string;
  fill?: string;
}
export interface Slide {
  name: string;
  width: number;
  height: number;
  items: SlideItem[];
  text: string;
  unsupported: string[];
  background?: string;
  notes?: string;
  hidden?: boolean;
  transition?: import('../slides/transitions').Transition;
  duration?: number;
  advance?: number;
  noClick?: boolean;
}
export function imageData(entries: Record<string, Uint8Array>, path: string) {
  const bytes = entries[path];
  if (!bytes) throw new Error('A presentation image is missing or externally linked.');
  const type = /\.png$/i.test(path) ? 'image/png' : /\.jpe?g$/i.test(path) ? 'image/jpeg' : null;
  if (!type) throw new Error('Only embedded PNG/JPEG presentation images are supported.');
  let binary = '';
  for (let i = 0; i < bytes.length; i += 16384)
    binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return 'data:' + type + ';base64,' + btoa(binary);
}
export function relativePath(path: string, target: string) {
  if (/^[a-z]+:|^\/\/|[\\?#]/i.test(target))
    throw new Error('External presentation resources are not loaded.');
  const parts = target.startsWith('/') ? [] : path.split('/').slice(0, -1);
  for (const part of target.split('/')) {
    if (part === '..') {
      if (!parts.length) throw new Error('Invalid package path.');
      parts.pop();
    } else if (part && part !== '.') parts.push(part);
  }
  return parts.join('/');
}
