import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { abortable } from '../ocr/cancel';
import { type Format, type Options, type Result, textBlob } from './types';
import { escapeXml } from './xml';
GlobalWorkerOptions.workerSrc = workerUrl;
export async function convertPdf(
  file: File,
  target: Format,
  options: Options,
  signal: AbortSignal,
  progress: (s: string) => void,
): Promise<Result> {
  const task = getDocument({ data: await file.arrayBuffer() });
  const cancel = () => {
    void task.destroy();
  };
  signal.addEventListener('abort', cancel, { once: true });
  try {
    const pdf = await abortable(task.promise, signal);
    if (pdf.numPages > 100)
      throw new Error(
        'Converter supports up to 100 PDF pages per file. Split a larger PDF in PDF Studio.',
      );
    const outputs: Result['outputs'] = [],
      texts: string[] = [];
    let total = 0;
    for (let i = 1; i <= pdf.numPages; i++) {
      signal.throwIfAborted();
      progress(`Converting PDF page ${i} of ${pdf.numPages}`);
      const page = await pdf.getPage(i);
      if (['txt', 'html', 'md'].includes(target)) {
        const content = await page.getTextContent();
        texts.push(
          content.items
            .map((item) =>
              'str' in item ? item.str + ('hasEOL' in item && item.hasEOL ? '\n' : ' ') : '',
            )
            .join('')
            .trim(),
        );
      } else {
        const native = page.getViewport({ scale: options.dpi / 72 });
        const scale = Math.min(
          options.dpi / 72,
          (Math.sqrt(12_000_000 / (native.width * native.height)) * options.dpi) / 72,
        );
        const viewport = page.getViewport({ scale });
        if (viewport.width > 8192 || viewport.height > 8192)
          throw new Error('PDF page exceeds the supported pixel dimensions.');
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        try {
          await abortable(page.render({ canvas, viewport }).promise, signal);
          signal.throwIfAborted();
          const type = 'image/' + (target === 'jpg' ? 'jpeg' : target);
          const blob = await new Promise<Blob>((resolve, reject) =>
            canvas.toBlob(
              (b) => (b ? resolve(b) : reject(new Error('Could not encode this PDF page.'))),
              type,
              options.quality,
            ),
          );
          if (blob.type !== type) throw new Error('This browser cannot encode ' + target);
          outputs.push({ name: 'page-' + String(i).padStart(3, '0') + '.' + target, blob });
          total += blob.size;
          if (total > 100_000_000)
            throw new Error('PDF images exceed the 100 MB output limit. Lower the resolution.');
        } finally {
          canvas.width = 0;
          canvas.height = 0;
        }
      }
      page.cleanup();
    }
    if (texts.length) {
      if (texts.every((t) => !t))
        throw new Error('This PDF has no extractable text. Use OCR Studio for scanned pages.');
      const text =
        target === 'html'
          ? '<!doctype html><html><meta charset="utf-8"><body>' +
            texts
              .map(
                (t, i) =>
                  '<section><h1>Page ' + (i + 1) + '</h1><pre>' + escapeXml(t) + '</pre></section>',
              )
              .join('') +
            '</body></html>'
          : texts
              .map((t, i) => (target === 'md' ? '## Page ' + (i + 1) + '\n\n' : '') + t)
              .join('\n\n');
      outputs.push({ name: 'text.' + target, blob: textBlob(text, target) });
    }
    return {
      outputs,
      warnings: [
        'PDF text follows the source text layer; reading order, columns and tables may differ. Image conversion rasterizes every page.',
      ],
    };
  } catch (e) {
    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
    const message = e instanceof Error ? e.message : '';
    if (/password/i.test(message))
      throw new Error(
        'This PDF is encrypted. Unlock a separate copy in PDF Studio before converting.',
        { cause: e },
      );
    if (/Invalid PDF|PDF header|Missing PDF/i.test(message))
      throw new Error('This PDF is damaged or incomplete.', { cause: e });
    throw e;
  } finally {
    signal.removeEventListener('abort', cancel);
    void task.destroy();
  }
}
