import { generateJSON } from '@tiptap/core';
import { writerExtensions } from './extensions';
import { safeHtml } from './sanitize';
import { docxSetup, runningText, footerInfo } from './docxSetup';
import { type PageSetup, paragraph, type WriterNode } from './model';
export async function importWriter(
  file: File,
  signal: AbortSignal,
): Promise<{ setup?: PageSetup; body: WriterNode; warnings: string[] }> {
  if (file.size > 20_000_000)
    throw new Error('Writer imports are limited to 20 MB. Try a smaller copy.');
  let setup: PageSetup | undefined;
  let html: string;
  let warnings: string[];
  if (/\.docx$/i.test(file.name)) {
    const data = await file.arrayBuffer();
    signal.throwIfAborted();
    const result = await new Promise<{
      source?: string;
      header?: string;
      footer?: string;
      html: string;
      warnings: string[];
    }>((resolve, reject) => {
      const worker = new Worker(new URL('./import.worker.ts', import.meta.url), {
        type: 'module',
      });
      const cleanup = () => {
        worker.terminate();
        signal.removeEventListener('abort', cancel);
      };
      const cancel = () => {
        cleanup();
        reject(new DOMException('Cancelled', 'AbortError'));
      };
      signal.addEventListener('abort', cancel, { once: true });
      worker.onmessage = ({
        data,
      }: MessageEvent<{ html: string; warnings: string[]; error?: string }>) => {
        cleanup();
        if (data.error) reject(new Error(data.error));
        else resolve(data);
      };
      worker.onerror = () => {
        cleanup();
        reject(
          new Error('This DOCX could not be opened. It may be damaged, encrypted or too large.'),
        );
      };
      signal.throwIfAborted();
      worker.postMessage(data, [data]);
    });
    html = result.html;
    warnings = result.warnings;
    if (result.source)
      try {
        setup = docxSetup(result.source);
        if (setup) {
          setup.header = runningText(result.header);
          const info = footerInfo(result.footer);
          setup.footer = info.text;
          setup.numbers = info.numbers;
          setup.totalPages = 'totalPages' in info && info.totalPages === true;
        }
        if (setup)
          warnings.push(
            'Review paper size, margins and page numbering. Supported single-section settings were applied.',
          );
      } catch {
        warnings.push('Page settings could not be read. Default paper settings applied.');
      }
  } else if (/\.(html?|txt|md)$/i.test(file.name)) {
    const text = await file.text();
    signal.throwIfAborted();
    if (!/\.html?$/i.test(file.name))
      return { body: { type: 'doc', content: text.split(/\r?\n/).map(paragraph) }, warnings: [] };
    html = text;
    warnings = ['HTML is sanitized. Scripts, external images and unsupported styling are removed.'];
  } else
    throw new Error(
      'Choose DOCX, HTML or TXT. Legacy .doc, ODT and RTF import are not supported in Writer yet.',
    );
  return { setup, body: generateJSON(safeHtml(html), writerExtensions) as WriterNode, warnings };
}
