import type { StoredFile } from '../../../lib/storage';
import { projectType, type OcrProject } from '../../ocr/types';
import { Revision, type Rules, type Sample } from './rules';
export type Output = { name: string; blob: Blob; id: string; count: number; samples: Sample[] };
export type Request = { file: StoredFile; rules: Rules };
export function finish(
  id: string,
  name: string,
  blob: Blob | undefined,
  edit: Revision,
): Output | undefined {
  if (!edit.count || !blob) return;
  return { id, name, blob, count: edit.count, samples: edit.samples };
}
export async function transform({ file, rules }: Request) {
  const edit = new Revision(rules),
    id = crypto.randomUUID();
  const ext = file.name.split('.').pop()!.toLowerCase();
  const base = Array.from(
    ('Revised ' + file.name.replace(/\.[^.]+$/, '')).replace(/[\\/:*?"<>|]/g, '-'),
  )
    .slice(0, 80)
    .join('')
    .trim();
  const name = base + '.' + ext;
  if (ext === 'pdf' || file.type === 'application/pdf') {
    const { revisePdf } = await import('./pdf');
    return finish(id, base + '.pdf', await revisePdf(file.blob, edit), edit);
  }
  const raw = new TextDecoder('utf-8', { fatal: true, ignoreBOM: /^(txt|md)$/.test(ext) }).decode(
    await file.blob.arrayBuffer(),
  );
  let data: string;
  if (file.type === projectType) {
    const project = JSON.parse(raw) as OcrProject;
    if (project.version !== 1 || !Array.isArray(project.languages) || !Array.isArray(project.pages))
      throw Error('Unsupported OCR project.');
    for (const page of project.pages)
      for (const line of page.lines ?? []) line.text = edit.line(line.text, 'Page ' + page.number);
    data = JSON.stringify({ ...project, id, name: base });
  } else if (['opendoc', 'opensheet', 'openslides'].includes(ext)) {
    const { project } = await import('./projects');
    data = await project(raw, ext, id, base, edit);
  } else if (['txt', 'md'].includes(ext) && !raw.includes('\0')) data = edit.line(raw, 'Text');
  else throw Error('Unsupported file. Use a native project, Office document, PDF or UTF-8 text.');
  return finish(id, name, new Blob([data], { type: file.type }), edit);
}
