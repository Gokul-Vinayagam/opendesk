import { generateJSON } from '@tiptap/core';
import { writerExtensions } from '../writer/extensions';
import { safeHtml } from '../writer/sanitize';
import type { WriterNode } from '../writer/model';
import { convertDocument, documentOutput } from './documents';
import { convertImage } from './images';
import { convertPdf } from './pdf';
import { convertPresentation } from './presentation';
import { jsonXml, xmlJson } from './jsonXml';
import { xmlDocument } from './xml';
import { documents, sheets, pictures, targets, limitation } from './matrix';
import { workerRequest } from './worker';
import { type Format, type Options, type Result, textBlob, outputName, safeName } from './types';
export async function convert(
  file: File,
  source: Format | 'unknown',
  target: Format,
  options: Options,
  index: number,
  signal: AbortSignal,
  progress: (s: string) => void,
): Promise<Result> {
  signal.throwIfAborted();
  if (file.size > 30_000_000)
    throw new Error('Converter accepts files up to 30 MB. Split or reduce the source first.');
  if (!targets(source).includes(target))
    throw new Error('This conversion direction is not supported.');
  let result: Result;
  if (source === 'zip') {
    progress('Checking and extracting archive…');
    const entries = await workerRequest<Record<string, Uint8Array>>(
      () => new Worker(new URL('./archive.worker.ts', import.meta.url), { type: 'module' }),
      { mode: 'unpack', data: await file.arrayBuffer() },
      signal,
      progress,
    );
    result = {
      outputs: Object.entries(entries).map(([name, data], i) => ({
        name: String(i + 1).padStart(3, '0') + '-' + safeName(name.replaceAll('/', '-')),
        blob: new Blob([data as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' }),
      })),
      warnings: [
        'Archive entries were extracted as opaque copies, not executed or individually converted. Folder paths are flattened and numbered.',
      ],
    };
    if (!result.outputs.length) throw new Error('This archive contains no regular files.');
    return result;
  }
  if (target === 'zip') {
    progress('Packing unchanged source…');
    const bytes = await workerRequest<Uint8Array>(
      () => new Worker(new URL('./archive.worker.ts', import.meta.url), { type: 'module' }),
      {
        mode: 'pack',
        files: [{ name: safeName(file.name), data: new Uint8Array(await file.arrayBuffer()) }],
      },
      signal,
      progress,
    );
    result = {
      outputs: [
        {
          name: 'archive.zip',
          blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/zip' }),
        },
      ],
      warnings: ['ZIP contains an unchanged copy of the source.'],
    };
  } else if (documents.includes(source as Format))
    result = await convertDocument(file, source as Format, target, signal, progress);
  else if (pictures.includes(source as Format))
    result = await convertImage(file, source as Format, target, options, signal, progress);
  else if (source === 'pdf') result = await convertPdf(file, target, options, signal, progress);
  else if (source === 'pptx' || source === 'odp')
    result = await convertPresentation(file, source, target, options, signal, progress);
  else if (source === 'xml' || (source === 'json' && target === 'xml')) {
    progress('Converting structured data…');
    const content = source === 'xml' ? xmlJson(await file.text()) : jsonXml(await file.text());
    if (target === 'xml') xmlDocument(content);
    result = {
      outputs: [{ name: 'data.' + target, blob: textBlob(content, target) }],
      warnings: [
        'XML → JSON preserves element/attribute/text order in an OpenDesk tree schema; comments and processing instructions are omitted. Generic JSON → XML uses typed value/entry elements.',
      ],
    };
  } else if (sheets.includes(source as Format) || source === 'json') {
    result = await workerRequest<Result>(
      () => new Worker(new URL('./spreadsheet.worker.ts', import.meta.url), { type: 'module' }),
      { data: await file.arrayBuffer(), source, target, options },
      signal,
      progress,
    );
    if (target === 'pdf') {
      const html = await result.outputs[0].blob.text();
      if ((html.match(/<tr>/g) || []).length > 1000)
        throw new Error(
          'Spreadsheet PDF is limited to 1,000 rows. Use a workbook output for larger data.',
        );
      const body = generateJSON(safeHtml(html), writerExtensions) as WriterNode;
      result.outputs = [
        {
          name: 'workbook.pdf',
          blob: await documentOutput(body, 'pdf', file.name, signal, progress),
        },
      ];
    }
  } else throw new Error('This source is unsupported. ZIP can preserve the original.');
  let total = 0;
  for (const output of result.outputs) {
    signal.throwIfAborted();
    total += output.blob.size;
    if (total > 120_000_000) throw new Error('Converted output exceeds the 120 MB job limit.');
    progress('Validating ' + output.name + '…');
    await workerRequest<boolean>(
      () => new Worker(new URL('./validate.worker.ts', import.meta.url), { type: 'module' }),
      { blob: output.blob, extension: target },
      signal,
      progress,
    );
  }
  const base = outputName(file.name, target, options, index);
  result.outputs = result.outputs.map((o, i) => ({
    ...o,
    name:
      result.outputs.length === 1
        ? base
        : base.replace(/\.[^.]+$/, '') +
          '-' +
          String(i + 1).padStart(3, '0') +
          '-' +
          safeName(o.name),
  }));
  result.warnings = [...new Set([...result.warnings, limitation(source, target)])];
  return result;
}
