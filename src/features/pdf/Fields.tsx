import FormExchange from './FormExchange';
import type { Studio } from './useStudio';
import type { FormValue } from './studioTypes';
export default function Fields({ s }: { s: Studio }) {
  function update(name: string, value: FormValue['value']) {
    s.setValues((prev) => [...prev.filter((f) => f.name !== name), { name, value }]);
  }
  if (!s.fields) return null;
  if (!s.fields.length) return <p>No supported AcroForm fields found.</p>;
  return (
    <>
      <strong>
        {
          s.fields.filter(
            (f) =>
              f.kind !== 'unsupported' &&
              String(s.values.find((v) => v.name === f.name)?.value ?? f.value).trim() &&
              !['false'].includes(
                String(s.values.find((v) => v.name === f.name)?.value ?? f.value),
              ),
          ).length
        }{' '}
        filled · {s.fields.length} fields
      </strong>
      <FormExchange s={s} />
      {s.fields.map((f) => {
        const value = s.values.find((v) => v.name === f.name)?.value ?? f.value;
        return (
          <label key={f.name}>
            {f.name}
            {f.required ? ' (required)' : ''}
            {f.maxLength ? ' · ' + f.maxLength + ' character limit' : ''}
            {f.kind === 'unsupported' ? (
              ' (unsupported)'
            ) : f.kind === 'checkbox' ? (
              <input
                type="checkbox"
                disabled={f.readOnly}
                checked={Boolean(value)}
                onChange={(e) => update(f.name, e.target.checked)}
              />
            ) : f.kind === 'text' ? (
              <textarea
                rows={f.multiline ? 4 : 1}
                maxLength={f.maxLength}
                aria-required={f.required}
                disabled={f.readOnly}
                value={String(value)}
                onChange={(e) => update(f.name, e.target.value)}
              />
            ) : f.multi ? (
              <select
                multiple
                disabled={f.readOnly}
                value={Array.isArray(value) ? value : []}
                onChange={(e) =>
                  update(
                    f.name,
                    Array.from(e.currentTarget.selectedOptions, (o) => o.value),
                  )
                }
              >
                {f.options.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            ) : (
              <select
                disabled={f.readOnly}
                value={Array.isArray(value) ? (value[0] ?? '') : String(value)}
                onChange={(e) =>
                  update(
                    f.name,
                    f.kind === 'dropdown'
                      ? e.target.value
                        ? [e.target.value]
                        : []
                      : e.target.value,
                  )
                }
              >
                <option value="">Clear selection</option>
                {f.options.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            )}
          </label>
        );
      })}
      <p>Save to update the PDF fields. Read-only and unsupported fields stay unchanged.</p>
    </>
  );
}
