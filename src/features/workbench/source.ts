import { getFile, type FileInfo } from '../../lib/storage';
import { projectType, pageText, type OcrProject } from '../ocr/types';
export function readable(f: FileInfo) {
  return (
    f.type === projectType ||
    /\.(txt|csv|tsv|md|pdf|opendoc|opensheet|openslides|rtf|odt|docx|xlsx|pptx)$/i.test(f.name)
  );
}
export async function extract(id: string, signal: AbortSignal, locations?: string[]) {
  signal.throwIfAborted();
  const file = await getFile(id);
  signal.throwIfAborted();
  if (!file || !readable(file) || file.size > 30000000)
    throw Error('Choose an available text source up to 30 MB.');
  return extractContent(file, signal, locations);
}
export async function extractContent(
  file: { name: string; blob: Blob; type?: string },
  signal: AbortSignal,
  locations?: string[],
) {
  const { name, blob } = file;
  signal.throwIfAborted();
  let text = '';
  const append = (part: string, location = '') => {
    signal.throwIfAborted();
    if (text.length + part.length > 200000)
      throw Error('This source exceeds 200,000 characters. Paste a shorter selection.');
    if (locations)
      for (const sentence of part.split(/\r?\n+|(?<=[.!?。！？।])\s+/u))
        if (sentence.trim()) locations.push(location);
    text += part + '\n';
  };
  if (file.type === projectType) {
    const project = JSON.parse(await blob.text()) as OcrProject;
    for (const page of project.pages) append(pageText(page), 'Page ' + page.number);
  } else if (/\.pdf$/i.test(name)) {
    const { getDocument } = await import('../../lib/pdfRenderer');
    const data = await blob.arrayBuffer();
    signal.throwIfAborted();
    const task = getDocument({ data });
    const stop = () => void task.destroy();
    signal.addEventListener('abort', stop, { once: true });
    try {
      const doc = await task.promise;
      for (let i = 1; i <= doc.numPages; i++) {
        signal.throwIfAborted();
        const page = await doc.getPage(i);
        const data = await page.getTextContent();
        append(data.items.map((it) => ('str' in it ? it.str : '')).join(' '), 'Page ' + i);
        page.cleanup();
      }
    } finally {
      signal.removeEventListener('abort', stop);
      await task.destroy();
    }
  } else if (/\.(odt|rtf)$/i.test(name)) {
    const { importWriter } = await import('../writer/import');
    const { plainText } = await import('../writer/model');
    const { body } = await importWriter(new File([blob], name), signal);
    body.content?.forEach((block, i) => append(plainText(block), 'Block ' + (i + 1)));
  } else if (/\.(docx|xlsx|pptx)$/i.test(name)) {
    const { loadOffice } = await import('../files/officeCopy');
    const { textRuns } = await import('../slides/preserve');
    const src = await loadOffice(new File([blob], name), signal);
    for (let i = 0; i < src.paths.length; i++) {
      append(
        textRuns(src, i)
          .map((r) => r.text)
          .join(' '),
        src.paths[i],
      );
      await new Promise((r) => setTimeout(r, 0));
    }
  } else if (/\.opendoc$/i.test(name)) {
    const { plainText, readWriter } = await import('../writer/model');
    append(plainText(readWriter(await blob.text()).body));
  } else if (/\.openslides$/i.test(name)) {
    const { readDeck } = await import('../slides/model');
    for (const [index, slide] of readDeck(await blob.text()).slides.entries())
      append(
        [
          slide.name,
          ...slide.items.flatMap((o) => [o.text, ...(o.rows ?? []).map((row) => row.join(' '))]),
          slide.notes,
        ].join('\n'),
        'Slide ' + (index + 1),
      );
  } else if (/\.opensheet$/i.test(name)) {
    const { readNative } = await import('../sheets/validate');
    for (const sheet of readNative(await blob.text()).sheets) {
      append(sheet.name);
      for (const [k, c] of Object.entries(sheet.cells))
        if (c.input) append(k + ' ' + c.input, sheet.name + ' · ' + k);
    }
  } else append(await blob.text());
  if (!text.trim())
    throw Error('No readable text. For scanned pages, recognize the text in OCR Studio first.');
  return text.trim();
}
