import type { FormField, FormValue } from './studioTypes';
export function importValues(fields: FormField[], raw: string): FormValue[] {
  if (raw.length > 2000000) throw Error('Choose a JSON file under 2 MB.');
  const data = JSON.parse(raw) as { version: number; fields: FormValue[] };
  if (data?.version !== 1 || !Array.isArray(data.fields) || data.fields.length > fields.length)
    throw Error('Choose a matching OpenDesk field export.');
  const byName = new Map(fields.map((f) => [f.name, f]));
  return data.fields.map(({ name, value }) => {
    const f = byName.get(name);
    if (!f || f.readOnly || f.kind === 'unsupported')
      throw Error('Unknown, duplicated or read-only field.');
    byName.delete(name);
    const valid =
      f.kind === 'text'
        ? typeof value === 'string' &&
          value.length <= (f.maxLength ?? 100000) &&
          (!/[\r\n]/.test(value) || f.multiline)
        : f.kind === 'checkbox'
          ? typeof value === 'boolean'
          : f.kind === 'radio'
            ? typeof value === 'string' && (!value || f.options.includes(value))
            : Array.isArray(value) &&
              value.length <= (f.multi ? f.options.length : 1) &&
              new Set(value).size === value.length &&
              value.every((v) => typeof v === 'string' && f.options.includes(v));
    if (!valid) throw Error('Invalid value for ' + name + '.');
    return { name, value };
  });
}
export function answersFromRow(
  fields: FormField[],
  values: Record<string, import('../sheets/model').Value>,
  row: number,
  header = 1,
) {
  if (!Number.isInteger(header) || header < 1 || header >= row)
    throw Error('Select a header row before the answers.');
  if (!Number.isInteger(row) || row < 2 || row > 50000)
    throw Error('Choose a data row from 2 to 50,000.');
  const lookup = new Map(fields.map((f) => [f.name, f])),
    answers: FormValue[] = [];
  for (const [ref, label] of Object.entries(values)) {
    const match = ref.match(/^([A-Z]+)([1-9]\d*)$/);
    const col = match && Number(match[2]) === header ? match[1] : undefined;
    if (!col || typeof label !== 'string') continue;
    const f = lookup.get(label);
    if (!f) continue;
    const raw = values[col + row];
    if (raw === undefined || raw === '') continue;
    const text = String(raw);
    if (/^#(REF!|VALUE!|DIV\/0!|NAME\?|N\/A|NUM!|SPILL!|CALC!)/.test(text))
      throw Error('Check formula in ' + col + row);
    if (f.kind === 'checkbox' && !/^(yes|no|true|false|0|1)$/i.test(text))
      throw Error('Use Yes or No for ' + label);
    answers.push({
      name: label,
      value:
        f.kind === 'checkbox'
          ? /^(yes|true|1)$/i.test(text)
          : f.kind === 'dropdown'
            ? f.multi
              ? text.split('|').map((v) => v.trim())
              : [text]
            : text,
    });
  }
  if (!answers.length)
    throw Error('No matching values in this row. Check the header row for exact field names.');
  return importValues(fields, JSON.stringify({ version: 1, fields: answers }));
}
