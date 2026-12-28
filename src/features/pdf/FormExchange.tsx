import { useState } from 'react';
import type { Studio } from './useStudio';
import { importValues } from './formData';
import { createTextFile, downloadFile } from '../../lib/storage';
export default function FormExchange({ s }: { s: Studio }) {
  const [info, say] = useState('');
  const values = new Map(s.values.map((v) => [v.name, v.value]));
  const fields = (s.fields ?? [])
    .filter((f) => !f.readOnly && f.kind !== 'unsupported')
    .map((f) => ({ ...f, value: values.get(f.name) ?? f.value }));
  const missing = fields.filter((f) => f.required && (!f.value || !String(f.value).trim()));
  return (
    <details>
      <summary>Review and transfer form values</summary>
      <p>
        {missing.length
          ? 'Required fields left · ' + missing.map((f) => f.name).join(', ')
          : 'All editable required fields are filled.'}
      </p>
      <p>
        JSON includes private answers in plain text. Import replaces matching editable values.
        Review them before saving.
      </p>
      <button
        onClick={() => {
          const blob = new Blob(
            [
              JSON.stringify(
                { version: 1, fields: fields.map(({ name, value }) => ({ name, value })) },
                null,
                2,
              ),
            ],
            { type: 'application/json' },
          );
          downloadFile({
            ...createTextFile('answers.json'),
            blob,
            type: blob.type,
            size: blob.size,
          });
        }}
      >
        Export answers
      </button>
      <label>
        Import answers
        <input
          type="file"
          accept=".json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            try {
              if (file.size > 2000000) throw Error('Choose a file under 2 MB.');
              const next = importValues(fields, await file.text());
              if (!confirm('Apply ' + next.length + ' answers to the open form?')) return;
              const names = new Set(next.map((x) => x.name));
              s.setValues((old) => [...old.filter((x) => !names.has(x.name)), ...next]);
              say('Imported ' + next.length + ' values. Review before saving.');
            } catch (e) {
              say(e instanceof Error ? e.message : 'Check this JSON file.');
            }
          }}
        />
      </label>
      {info && <p role="status">{info}</p>}
    </details>
  );
}
