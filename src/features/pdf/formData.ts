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
