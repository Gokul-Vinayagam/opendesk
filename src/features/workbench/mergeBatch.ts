import type { StoredFile } from '../../lib/storage';
import { prepareProject } from './templateFile';
export type MergeJob = {
  template: Pick<StoredFile, 'name' | 'blob'>;
  name: string;
  text: string;
  clean: boolean;
  office: boolean;
  allowBlank: boolean;
};
export function records(text: string, allowBlank = false) {
  if (text.length > 200000) throw Error('Use at most 200,000 characters.');
  const rows = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n');
  const keys = rows
    .shift()!
    .replace(/^\ufeff/, '')
    .split('\t')
    .map((k) => k.trim());
  if (!rows.length || rows.length > 50 || keys.length > 100)
    throw Error('Use a header row and 1–50 records with up to 100 columns.');
  if (
    keys.some((k) => !k || k.length > 80 || /[{}=]/.test(k)) ||
    new Set(keys).size !== keys.length
  )
    throw Error('Give each column a unique, nonempty field name.');
  return rows.map((line, index) => {
    const cells = line.split('\t');
    if (cells.length !== keys.length || !line.trim())
      throw Error('Check the number of columns in row ' + (index + 2) + '.');
    for (const [j, v] of cells.entries()) {
      if (v.length > 500 || (!allowBlank && !v.trim()) || /\p{Cc}/u.test(v))
        throw Error(
          'Check ' +
            keys[j] +
            ' in row ' +
            (index + 2) +
            '. Use up to 500 characters without control codes. Enable blank values if needed.',
        );
    }
    return new Map(keys.map((k, j) => [k, cells[j]]));
  });
}
async function encode(project: Awaited<ReturnType<typeof prepareProject>>, office: boolean) {
  if (!office) {
    const ext = { writer: 'opendoc', sheets: 'opensheet', slides: 'openslides' }[project.kind];
    return { ext, bytes: new TextEncoder().encode(JSON.stringify(project.data)) };
  }
  if (project.kind === 'slides') {
    const { pptxExport } = await import('../slides/pptxExport');
    return { ext: 'pptx', bytes: new Uint8Array(await pptxExport(project.data)) };
  }
  if (project.kind === 'writer') {
    const { docxExport } = await import('../writer/docxExport');
    return {
      ext: 'docx',
      bytes: new Uint8Array(await (await docxExport(project.data)).arrayBuffer()),
    };
  }
  const { calculate } = await import('../sheets/formulas');
  const { exportBook } = await import('../sheets/io');
  const out = exportBook(project.data, calculate(project.data), 'xlsx');
  return { ext: 'xlsx', bytes: new Uint8Array(await out[0].blob.arrayBuffer()) };
}
export async function mergeBatch(job: MergeJob, progress: (s: string) => void = () => {}) {
  const rows = records(job.text, job.allowBlank);
  const name = job.name.trim();
  if (!name || name.length > 72 || /[\\/:*?"<>|\p{Cc}]/u.test(name))
    throw Error('Use a short file name without special characters (72 characters maximum).');
  if (job.template.blob.size * rows.length > 60000000)
    throw Error('Choose fewer rows or a smaller template. The batch limit is 60 MB.');
  const { projectLines } = await import('./projectText');
  const lines = await projectLines(job.template, true);
  if (!lines.some((line) => /\{\{[^{}]+\}\}/.test(line)))
    throw Error('Add template fields such as {{Name}} to editable text first.');
  const files: Record<string, Uint8Array> = {};
  let total = 0;
  for (const [i, fields] of rows.entries()) {
    const title = name + ' ' + String(i + 1).padStart(2, '0');
    progress('Preparing ' + (i + 1) + ' of ' + rows.length);
    try {
      const project = await prepareProject(job.template, title, job.clean, fields);
      const { ext, bytes } = await encode(project, job.office);
      if (bytes.length > 30000000 || (total += bytes.length) > 60000000)
        throw Error('Output too large. Reduce the batch or simplify the template.');
      files[title + '.' + ext] = bytes;
    } catch (e) {
      throw Error(
        'Row ' +
          (i + 2) +
          ' · ' +
          (e instanceof Error ? e.message : 'Could not prepare this record.'),
        { cause: e },
      );
    }
  }
  const { zipSync } = await import('fflate');
  return zipSync(files, { level: job.office ? 0 : 3 }).slice().buffer;
}
