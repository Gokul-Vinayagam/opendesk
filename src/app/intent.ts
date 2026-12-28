// Start downloading the requested module on pointer or keyboard intent.
// Native import coalesces simultaneous requests. Skip speculation on metered data.
export function warm(load: () => Promise<unknown>) {
  const network = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (network?.saveData) return;
  void load().catch(() => {
    /* Actual navigation handles offline errors. */
  });
}
export function onIntent(load: () => Promise<unknown>) {
  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    warm(load);
  };
  return { onPointerEnter: start, onPointerDown: start, onFocus: start };
}
export const studiosOnDemand = {
  writer: () => import('../features/writer/WriterStudio'),
  slides: () => import('../features/slides/SlidesStudio'),
  sheets: () => import('../features/sheets/SheetsStudio'),
  pdf: () => import('../features/pdf/PdfLibrary'),
  ocr: () => import('../features/ocr/OcrStudio'),
  convert: () => import('../features/converter/ConverterStudio'),
};
export const editors = {
  writer: () => import('../features/writer/WriterEditor'),
  slides: () => import('../features/slides/DeckEditor'),
  sheets: () => import('../features/sheets/SheetEditor'),
  pdf: () => import('../features/pdf/PdfStudio'),
};
export function fileIntent(route: string) {
  const kind = route.split('/')[1]?.split('?')[0];
  return onIntent(async () => {
    if (kind === 'file') return import('../features/editor/Document');
    if (kind === 'ocr') return studiosOnDemand.ocr();
    if (kind === 'pdf') return editors.pdf();
    if (kind === 'writer' || kind === 'sheets' || kind === 'slides') {
      return Promise.all([
        studiosOnDemand[kind](),
        route.includes('?id=') ? editors[kind]() : undefined,
      ]);
    }
  });
}
