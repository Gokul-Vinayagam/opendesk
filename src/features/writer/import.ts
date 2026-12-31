import { directFormatting } from './directFormatting';
import { sectionImport } from './sectionImport';
import { readRunning } from './runningParts';
import { generateJSON } from '@tiptap/core';
import { writerExtensions } from './extensions';
import { safeHtml } from './sanitize';
import { docxSetup } from './docxSetup';
import { type PageSetup, paragraph, type WriterNode } from './model';
export async function importWriter(
  file: File,
  signal: AbortSignal,
): Promise<{ setup?: PageSetup; body: WriterNode; warnings: string[] }> {
  if (file.size > 20_000_000)
    throw new Error('Writer imports are limited to 20 MB. Try a smaller copy.');
  let setup: PageSetup | undefined;
  let html: string;
  let formatSource: string | undefined;
  let sectionSource: string | undefined;
  let warnings: string[];
  if (/\.docx$/i.test(file.name)) {
    const data = await file.arrayBuffer();
    signal.throwIfAborted();
    const result = await new Promise<{
      source?: string;
      parts?: Record<string, string>;
      relations?: string;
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
    formatSource = result.source;
    warnings = result.warnings;
    if (result.source)
      try {
        setup = docxSetup(result.source);
        if (
          setup &&
          result.parts &&
          readRunning(setup, result.source, result.relations ?? '', result.parts) === false
        )
          warnings.push('Section headers or footers differ. Check running text before sharing.');
        if (setup) {
          sectionSource = result.source;
          warnings.push('Shared paper settings applied. Review margins and page numbering.');
        } else
          warnings.push('Mixed or missing section settings. Check page layout before sharing.');
      } catch {
        warnings.push('Page settings could not be read. Default paper settings applied.');
      }
  } else if (/\.(odt|rtf)$/i.test(file.name)) {
    const { documentInput } = await import('../converter/documents');
    return documentInput(file, /\.odt$/i.test(file.name) ? 'odt' : 'rtf', signal);
  } else if (/\.(html?|txt|md)$/i.test(file.name)) {
    const text = await file.text();
    signal.throwIfAborted();
    if (!/\.html?$/i.test(file.name))
      return { body: { type: 'doc', content: text.split(/\r?\n/).map(paragraph) }, warnings: [] };
    html = text;
    warnings = ['HTML is sanitized. Scripts, external images and unsupported styling are removed.'];
  } else
    throw new Error(
      'Choose DOCX, ODT, RTF, HTML, Markdown or TXT. Convert legacy .doc files to DOCX first.',
    );
  let body = generateJSON(safeHtml(html), writerExtensions) as WriterNode;
  if (formatSource) {
    try {
      const formatted = directFormatting(formatSource, body);
      if (formatted === body)
        warnings.push('Direct text styles could not be matched. Check the imported formatting.');
      body = formatted;
    } catch {
      warnings.push('Direct text styles could not be matched. Check the imported formatting.');
    }
  }
  if (sectionSource) {
    const restored = sectionImport(sectionSource, body);
    if (restored) return { setup, body: restored, warnings };
    warnings.push(
      'Some section breaks could not be matched to imported paragraphs. Check page breaks.',
    );
  }
  return { setup, body, warnings };
}
