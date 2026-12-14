import { generateHTML, generateJSON } from '@tiptap/core';
import { marked } from 'marked';
import { writerExtensions } from '../writer/extensions';
import { importWriter } from '../writer/import';
import {
  readWriter,
  defaultSetup,
  plainText,
  type WriterDocument,
  type WriterNode,
} from '../writer/model';
import { exportDocx, htmlExport } from '../writer/export';
import { renderCancelable } from '../writer/pdfExport';
import { safeHtml } from '../writer/sanitize';
import { rtfText, toRtf } from './rtf';
import { odtHtml, toOdt } from './odt';
import { toMarkdown } from './markdown';
import { workerRequest } from './worker';
import { type Format, type Result, textBlob, mime } from './types';
export async function documentInput(
  file: File,
  source: Format,
  signal: AbortSignal,
): Promise<{ body: WriterNode; warnings: string[] }> {
  if (source === 'opendoc')
    return {
      body: readWriter(await file.text()).body,
      warnings: [
        'Document-level page settings are not transferred by Converter. Use Writer export to preserve them.',
      ],
    };
  if (source === 'docx' || source === 'html' || source === 'txt')
    return importWriter(
      new File([file], file.name.replace(/\.[^.]+$/, '') + '.' + source, { type: mime[source] }),
      signal,
    );
  let html: string;
  if (source === 'md') html = await marked.parse(await file.text());
  else if (source === 'rtf')
    html =
      '<p>' +
      rtfText(new TextDecoder('windows-1252').decode(await file.arrayBuffer()))
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('\n', '</p><p>') +
      '</p>';
  else if (source === 'odt') {
    const entries = await workerRequest<Record<string, Uint8Array>>(
      () => new Worker(new URL('./archive.worker.ts', import.meta.url), { type: 'module' }),
      { mode: 'unpack', data: await file.arrayBuffer() },
      signal,
      () => {},
    );
    html = odtHtml(entries);
  } else throw new Error('This document input is unsupported.');
  signal.throwIfAborted();
  return {
    body: generateJSON(safeHtml(html), writerExtensions) as WriterNode,
    warnings:
      source === 'rtf'
        ? [
            'RTF is extracted as text only; formatting, pictures, headers and embedded objects are omitted.',
          ]
        : [
            'Basic document structure is rebuilt. Source styles, comments, page layout and advanced fields may change.',
          ],
  };
}
export async function documentOutput(
  body: WriterNode,
  target: Format,
  name: string,
  signal: AbortSignal,
  progress: (s: string) => void,
): Promise<Blob> {
  const doc: WriterDocument = {
    version: 1,
    id: crypto.randomUUID(),
    name,
    body,
    setup: defaultSetup,
  };
  const html = generateHTML(body, writerExtensions);
  signal.throwIfAborted();
  if (target === 'docx') return exportDocx(doc, signal);
  if (target === 'pdf') return (await renderCancelable(doc, html, signal, progress)).blob;
  if (target === 'html') return htmlExport(doc, html);
  if (target === 'txt') return textBlob(plainText(body), 'txt');
  if (target === 'md') return textBlob(toMarkdown(body), 'md');
  if (target === 'rtf') return textBlob(toRtf(plainText(body)), 'rtf');
  if (target === 'odt')
    return new Blob([toOdt(body) as Uint8Array<ArrayBuffer>], { type: mime.odt });
  throw new Error('Unsupported document output.');
}
export async function convertDocument(
  file: File,
  source: Format,
  target: Format,
  signal: AbortSignal,
  progress: (s: string) => void,
): Promise<Result> {
  progress('Reading document structure…');
  const { body, warnings } = await documentInput(file, source, signal);
  progress('Creating ' + target.toUpperCase() + ' copy…');
  const blob = await documentOutput(body, target, file.name, signal, progress);
  return { outputs: [{ name: 'document.' + target, blob }], warnings };
}
