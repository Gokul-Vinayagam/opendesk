import type { FormField, FormValue } from './studioTypes';
import { answersFromRow } from './formData';
import type { Value } from '../sheets/model';
export function prepareBatch(
  fields: FormField[],
  values: Record<string, Value>,
  header: number,
  start: number,
  end: number,
) {
  if (!Number.isInteger(end) || end < start || end - start >= 50 || end > 50000)
    throw Error('Choose 1–50 consecutive answer rows.');
  if (fields.some((f) => f.kind === 'unsupported' || (f.value !== false && String(f.value).length)))
    throw Error('Use a blank form with supported fields only. Clear existing answers first.');
  const editable = fields.filter((f) => !f.readOnly);
  const needed = fields.filter((f) => f.required);
  const data: Record<string, Value> = {};
  const matched = new Set<string>();
  const labels = new Set(editable.map((f) => f.name));
  for (const [ref, cell] of Object.entries(values)) {
    const col = ref.match(/^([A-Z]+)(\d+)$/);
    if (!col || Number(col[2]) !== header || typeof cell !== 'string' || !labels.has(cell))
      continue;
    if (matched.has(cell)) throw Error('Duplicate field header ' + cell);
    matched.add(cell);
    data[ref] = cell;
  }
  const headers = Object.keys(data);
  let size = 0;
  return Array.from({ length: end - start + 1 }, (_, i) => {
    const row = i + start;
    const cells = { ...data };
    for (const address of headers) {
      const key = address.replace(/\d+$/, String(row));
      cells[key] = values[key] ?? '';
    }
    try {
      const answers = answersFromRow(editable, cells, row, header);
      const filled = new Set(
        answers.filter((f) => f.value !== false && String(f.value).trim()).map((f) => f.name),
      );
      const missing = needed.find((f) => !filled.has(f.name));
      if (missing) throw Error('Missing ' + missing.name);
      size += JSON.stringify(answers).length;
      if (size > 1000000) throw Error('Too many answers. Choose fewer rows.');
      return answers;
    } catch (e) {
      throw Error('Row ' + row + ' · ' + (e instanceof Error ? e.message : 'Check answers.'), {
        cause: e,
      });
    }
  });
}
export async function filledArchive(
  input: ArrayBuffer,
  rows: FormValue[][],
  start: number,
  flatten = false,
  combined = false,
) {
  if (!rows.length || rows.length > 50 || input.byteLength * rows.length > 64000000)
    throw Error('Reduce batch size.');
  const { editTask } = await import('./studioOperations');
  const { zipSync } = await import('fflate');
  const entries: Record<string, Uint8Array> = {};
  const { PDFDocument } = await import('pdf-lib');
  const packet = combined ? await PDFDocument.create() : undefined;
  let total = 0;
  for (const [i, values] of rows.entries()) {
    const result = await editTask({
      kind: 'edit',
      input,
      marks: [],
      values,
      flatten: flatten || combined,
    });
    if (!(result instanceof ArrayBuffer) || (total += result.byteLength) > 64000000)
      throw Error('Reduce batch size.');
    if (packet) {
      const src = await PDFDocument.load(result);
      if (packet.getPageCount() + src.getPageCount() > 500)
        throw Error('Reduce the batch to 500 pages or fewer.');
      for (const page of await packet.copyPages(src, src.getPageIndices())) packet.addPage(page);
    } else entries['form-row-' + (i + start) + '.pdf'] = new Uint8Array(result);
  }
  if (packet) {
    const data = await packet.save();
    if (data.byteLength > 64000000) throw Error('Reduce batch size.');
    return data.slice().buffer;
  }
  return zipSync(entries, { level: 0 }).slice().buffer;
}
