import { prepareBatch } from './formBatch';
import type { FormField } from './studioTypes';
export function formRows(fields: FormField[], rows: string[][], bytes: number) {
  const [headers, ...records] = rows;
  if (
    !headers?.length ||
    headers.length > 100 ||
    !records.length ||
    records.length > 50 ||
    records.some((r) => r.length !== headers.length)
  )
    throw Error('Use a heading row and 1–50 records of equal width with up to 100 columns.');
  if (bytes * records.length > 64000000) throw Error('Choose fewer rows. Batch limit is 64 MB.');
  const allowed = new Set(
    fields.filter((f) => !f.readOnly && f.kind !== 'unsupported').map((f) => f.name),
  );
  const unknown = headers.find((v) => !allowed.has(v));
  if (unknown !== undefined)
    throw Error('Check the field name “' + unknown + '”. Use exact editable field names.');
  const cells: Record<string, string> = {};
  // prepareBatch only requires unique column letters for indexing these in-memory rows.
  rows.forEach((r, i) =>
    r.forEach((v, j) => {
      const col =
        (j >= 26 ? String.fromCharCode(64 + Math.floor(j / 26)) : '') +
        String.fromCharCode(65 + (j % 26));
      cells[col + (i + 1)] = v;
    }),
  );
  return prepareBatch(fields, cells, 1, 2, rows.length);
}
