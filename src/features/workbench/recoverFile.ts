import { projectType, type OcrProject } from '../ocr/types';
import { createTextFile, putFile, type StoredFile } from '../../lib/storage';
import { copyProject } from './templateFile';
export function recoveredName(f: StoredFile) {
  return ('Recovered ' + f.name.replace(/\.[^.]+$/, '').replace(/[\\/]/g, '-')).slice(0, 80).trim();
}
export async function recoverFile(
  files: StoredFile[],
  id: string,
  name: string,
  clean = false,
  fields = '',
) {
  const f = files.find((row) => row.id === id);
  if (
    !f ||
    f.id.startsWith('ocr-asset.') ||
    !name.trim() ||
    name.length > 80 ||
    /[\\/\r\n]/.test(name)
  )
    throw Error('Select an entry and enter a name of up to 80 characters without slashes.');
  if (/\.(opendoc|opensheet|openslides)$/i.test(f.name)) return copyProject(f, name, clean, fields);
  const file = createTextFile(name + (f.name.match(/\.[^./\\]+$/)?.[0] ?? ''));
  let blob = f.blob;
  const allocated: string[] = [];
  try {
    if (f.type === projectType) {
      const doc = JSON.parse(await f.blob.text()) as OcrProject;
      if (
        doc.version !== 1 ||
        doc.id !== f.id ||
        !Array.isArray(doc.pages) ||
        !Array.isArray(doc.languages)
      )
        throw Error('Check the OCR project version.');
      const { saveAsset } = await import('../ocr/assets');
      const mapped = new Map<string, string>();
      const assets = new Map(files.map((entry) => [entry.id, entry]));
      async function clone(key: string) {
        const existing = mapped.get(key);
        if (existing) return existing;
        const source = assets.get('ocr-asset.' + key);
        if (!source) throw Error('Missing OCR source in this backup.');
        const fresh = await saveAsset(source.blob);
        allocated.push(fresh);
        mapped.set(key, fresh);
        return fresh;
      }
      for (const page of doc.pages) {
        page.source = await clone(page.source);
        if (page.image) page.image = await clone(page.image);
      }
      blob = new Blob([JSON.stringify({ ...doc, id: file.id, name })], { type: projectType });
    }
    const result = { ...file, type: f.type, blob, size: blob.size };
    await putFile(result);
    return result;
  } catch (error) {
    if (allocated.length) {
      const { deleteAsset } = await import('../ocr/assets');
      await Promise.allSettled(allocated.map(deleteAsset));
    }
    throw error;
  }
}
