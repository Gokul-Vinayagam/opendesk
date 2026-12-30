import { fileRoute } from '../../lib/fileRoute';
export async function saveReview(output: string[][], header: number) {
  const { gridBook } = await import('./sharedGrid');
  const { saveBook, extent, scalar } = await import('../sheets/model');
  if (output.some((r) => r.some((v) => v.length > 32766)))
    throw Error('Shorten cells to 32,766 characters for Sheets.');
  const b = await gridBook(output, false);
  b.name = 'Reconciled table';
  const sheet = b.sheets[0];
  sheet.freeze = header;
  for (const c of Object.values(sheet.cells))
    if (!c.input.startsWith("'") && typeof scalar(c.input) !== 'string') c.input = "'" + c.input;
  const size = extent(sheet);
  sheet.rows = Math.max(sheet.rows, size.r + 1);
  sheet.cols = Math.max(sheet.cols, size.c + 1);
  const { readNative } = await import('../sheets/validate');
  return fileRoute(await saveBook(readNative(JSON.stringify(b))));
}
