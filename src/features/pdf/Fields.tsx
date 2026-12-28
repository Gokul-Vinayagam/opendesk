import { useState } from 'react';
import FormExchange from './FormExchange';
import type { Studio } from './useStudio';
import type { FormValue } from './studioTypes';
export default function Fields({ s }: { s: Studio }) {
  const [current, focus] = useState('');
  const [search, find] = useState(''),
    [filter, select] = useState('all');
  const edited = new Map(s.values.map((v) => [v.name, v.value]));
  function update(name: string, value: FormValue['value']) {
    s.setValues((prev) => [...prev.filter((f) => f.name !== name), { name, value }]);
  }
  if (!s.fields) return null;
  if (!s.fields.length) return <p>No supported AcroForm fields found.</p>;
  const matches = s.fields.filter((f) => {
    if (!f.name.toLowerCase().includes(search.trim().toLowerCase())) return false;
    const value = edited.get(f.name) ?? f.value;
    if (filter === 'required' && current !== f.name)
      return (
        f.required && !f.readOnly && f.kind !== 'unsupported' && (!value || !String(value).trim())
      );
    if (filter === 'edited') return edited.has(f.name);
    return true;
  });
  return (
    <>
      <strong>
        {
          s.fields.filter((f) => {
            const v = edited.get(f.name) ?? f.value;
            return f.kind !== 'unsupported' && v !== false && String(v).trim();
          }).length
        }{' '}
        filled · {s.fields.length} fields
      </strong>
      <FormExchange s={s} />
      <label>
        Find form fields
        <input type="search" value={search} onChange={(e) => find(e.target.value)} />
      </label>
      <label>
        Show fields
        <select value={filter} onChange={(e) => select(e.target.value)}>
          <option value="all">All fields</option>
          <option value="required">Missing required answers</option>
          <option value="edited">Edited fields</option>
        </select>
      </label>
      <p role="status">{matches.length} matching fields</p>
      {edited.size > 0 && (
        <button
          onClick={() => {
            if (confirm('Discard all unsaved form answers?')) s.setValues([]);
          }}
        >
          Reset form edits
        </button>
      )}
      {matches.map((f) => {
        const value = edited.get(f.name) ?? f.value;
        return (
          <label key={f.name} onFocus={() => focus(f.name)} onBlur={() => focus('')}>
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
