import { compare, type Binding } from './deviceUpdate';
import { createTextFile, putFile } from '../../lib/storage';
export function textRegions(a: string[], b: string[]) {
  let start = 0;
  while (start < a.length && a[start] === b[start]) start++;
  let x = a.length,
    y = b.length;
  while (x > start && y > start && a[x - 1] === b[y - 1]) {
    x--;
    y--;
  }
  return {
    prefix: a.slice(0, start),
    suffix: a.slice(x),
    workspace: a.slice(start, x),
    device: b.slice(start, y),
  };
}
export function combineText(regions: ReturnType<typeof textRegions>, middle: string[]) {
  return [...regions.prefix, ...middle, ...regions.suffix].join('\n');
}
export async function saveResolution(
  binding: Binding,
  localHash: string,
  deviceHash: string,
  text: string,
) {
  const { device, hash, local, file } = await compare(binding);
  if (device !== deviceHash || hash !== localHash)
    throw Error('One of the copies changed. Compare again before saving.');
  if (!/\.(txt|md)$/i.test(local.name) || !/\.(txt|md)$/i.test(file.name) || text.length > 1000000)
    throw Error('Use a text or Markdown file up to one million characters.');
  const blob = new Blob([text], { type: 'text/plain' });
  const result = { ...createTextFile('Merged ' + local.name), blob, size: blob.size };
  await putFile(result);
  return result;
}
