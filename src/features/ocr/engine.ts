import { createWorker, OEM, PSM, type Worker } from 'tesseract.js';
import { abortable } from './cancel';
import { preprocess } from './preprocess';
import { renderSource } from './import';
import { saveAsset } from './assets';
import type { Language, OcrLine, OcrPage } from './types';
const base = new URL(import.meta.env.BASE_URL + 'ocr-assets/', location.origin).href;
export interface Progress {
  stage: string;
  fraction: number;
}
export async function openEngine(
  languages: Language[],
  signal: AbortSignal,
  progress: (value: Progress) => void,
  orientation = false,
): Promise<Worker> {
  if (!languages.length) throw new Error('Select at least one recognition language.');
  signal.throwIfAborted();
  const codes = orientation ? ['osd'] : languages;
  const cache = await caches.open('opendesk-ocr-v1');
  // Worker startup can use the HTTP cache without populating the service-worker
  // cache (notably WebKit's 304 responses). Persist it before reporting readiness.
  const workerUrl = base + 'worker.min.js';
  if (!(await cache.match(workerUrl))?.ok) {
    const response = await fetch(workerUrl, { signal, cache: 'reload' });
    if (!response.ok)
      throw new Error(
        'Offline worker is unavailable. Connect and prepare offline languages again.',
      );
    await cache.put(workerUrl, response);
  }
  for (const [index, code] of codes.entries()) {
    progress({ stage: 'Loading language ' + code, fraction: index / codes.length });
    const url = base + 'lang/' + code + '.traineddata.gz';
    const response = (await cache.match(url)) ?? (await fetch(url, { signal }));
    if (!response.ok)
      throw new Error(
        'Language model is unavailable offline. Download it while connected and retry.',
      );
    await cache.put(url, response);
  }
  signal.throwIfAborted();
  let worker: Worker | undefined;
  const cancelled = new Promise<never>((_, reject) => {
    signal.addEventListener(
      'abort',
      () => {
        void worker?.terminate();
        reject(new DOMException('Cancelled', 'AbortError'));
      },
      { once: true },
    );
  });
  let fail: (error: Error) => void = () => {};
  const failure = new Promise<never>((_, reject) => {
    fail = reject;
  });
  const opening = createWorker(codes, orientation ? OEM.TESSERACT_ONLY : OEM.LSTM_ONLY, {
    workerPath: base + 'worker.min.js',
    corePath: base + 'core/',
    langPath: base + 'lang/',
    errorHandler: () => fail(new Error('OCR engine could not load the selected language models.')),
    workerBlobURL: false,
    legacyCore: orientation,
    legacyLang: orientation,
    logger: ({ status, progress: fraction }) => progress({ stage: status, fraction }),
  }).then((created) => {
    worker = created;
    if (signal.aborted) {
      void created.terminate();
      signal.throwIfAborted();
    }
    return created;
  });
  return Promise.race([opening, cancelled, failure]);
}
export async function recognizePage(
  page: OcrPage,
  worker: Worker,
  signal: AbortSignal,
  orientationWorker?: Worker,
): Promise<OcrPage> {
  let source = await renderSource(page, signal);
  let settings = { ...page.settings };
  let detectedScript: string | undefined;
  if (orientationWorker && settings.orientation) {
    const detected = await abortable(orientationWorker.detect(source), signal);
    detectedScript = detected.data.script ?? undefined;
    const { orientation_degrees: degrees, orientation_confidence: confidence } = detected.data;
    if (degrees !== null && (confidence ?? 0) >= 5)
      settings = { ...settings, rotation: settings.rotation + degrees };
  }
  const raster = await preprocess(source, settings, signal);
  source = raster.blob;
  await worker.setParameters({
    tessedit_pageseg_mode:
      { auto: PSM.AUTO, block: PSM.SINGLE_BLOCK, sparse: PSM.SPARSE_TEXT, line: PSM.SINGLE_LINE }[
        settings.segmentation ?? 'auto'
      ] ?? PSM.AUTO,
    user_defined_dpi: '144',
  });
  const { data } = await abortable(
    worker.recognize(
      source,
      { rotateAuto: settings.deskew },
      { text: true, blocks: true, imageColor: true },
    ),
    signal,
  );
  signal.throwIfAborted();
  const lines: OcrLine[] = (data.blocks ?? []).flatMap((block, b) =>
    block.paragraphs.flatMap((paragraph, p) =>
      paragraph.lines.map((line) => ({
        text: line.text.trimEnd(),
        original: line.text.trimEnd(),
        confidence: line.confidence,
        box: line.bbox,
        block: b,
        paragraph: p,
        words: line.words.map((word) => ({
          text: word.text,
          box: word.bbox,
          confidence: word.confidence,
        })),
      })),
    ),
  );
  const result = data.imageColor ? await (await fetch(data.imageColor)).blob() : source;
  const image = await saveAsset(result);
  const bitmap = await createImageBitmap(result);
  const output: OcrPage = {
    ...page,
    image,
    width: bitmap.width,
    height: bitmap.height,
    lines,
    confidence: data.confidence,
    error: lines.length
      ? undefined
      : 'No printed text was recognized. Check the language and rotation, or try a higher-resolution scan.',
    detectedScript,
    angle: data.rotateRadians ?? undefined,
  };
  bitmap.close();
  return output;
}
export const ocrError = (error: unknown, cancelled = false): string => {
  if (cancelled || (error instanceof Error && error.name === 'AbortError'))
    return 'Cancelled. Completed pages are saved; you can resume the remaining pages.';
  if (error instanceof Error && /storage|quota/i.test(error.name + error.message))
    return 'Local storage is full. Export your results, free space in Settings, then retry.';
  return 'This page could not be processed. Check that the language assets are available, try a smaller image or adjust rotation, and retry. Originals are unchanged.';
};
