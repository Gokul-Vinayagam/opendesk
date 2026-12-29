import { useState } from 'react';
import { getFile, listCards, type FileInfo } from '../../lib/storage';
import type { Studio } from './useStudio';
import type { FormField, FormValue } from './studioTypes';
import { answersFromRow } from './formData';
export default function SheetAnswers({ s, fields }: { s: Studio; fields: FormField[] }) {
  const [files, list] = useState<FileInfo[]>([]),
    [id, pick] = useState(''),
    [row, choose] = useState(2),
    [busy, lock] = useState(false),
    [error, say] = useState(''),
    [answers, preview] = useState<FormValue[]>([]);
  async function load() {
    lock(true);
    say('');
    preview([]);
    try {
      const file = await getFile(id);
      if (!file || file.size > 30000000) throw Error('Choose a saved workbook up to 30 MB.');
      const { readNative } = await import('../sheets/validate');
      const { sheetTask } = await import('../sheets/client');
      const book = readNative(await file.blob.text());
      const { values } = await sheetTask<{ values: import('../sheets/model').Results }>(
        { mode: 'calculate', book },
        new AbortController().signal,
      );
      preview(answersFromRow(fields, values[book.sheets[0].id], row));
    } catch (e) {
      say(e instanceof Error ? e.message : 'Could not read this workbook.');
    } finally {
      lock(false);
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open)
          void listCards()
            .then((f) => list(f.filter((x) => /\.opensheet$/i.test(x.name))))
            .catch(() => say('Cannot load workbooks.'));
      }}
    >
      <summary>Fill from a saved workbook</summary>
      <p>
        Use the first sheet. Row 1 must contain exact field names. Blank cells leave answers
        unchanged. Use Yes or No for checkboxes and separate multiple choices with |.
      </p>
      <fieldset disabled={busy}>
        <label>
          Answers workbook
          <select
            value={id}
            onChange={(e) => {
              pick(e.target.value);
              preview([]);
            }}
          >
            <option value="">Choose a workbook</option>
            {files.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Answer row
          <input
            type="number"
            min={2}
            max={50000}
            value={row}
            onChange={(e) => {
              choose(+e.target.value);
              preview([]);
            }}
          />
        </label>
        <button disabled={!id} onClick={() => void load()}>
          Preview answers
        </button>
        {!!answers.length && (
          <>
            <ul>
              {answers.map((v) => (
                <li key={v.name}>
                  {v.name} · {String(v.value)}
                </li>
              ))}
            </ul>
            <button
              onClick={() => {
                const names = new Set(answers.map((a) => a.name));
                s.setValues((old) => [...old.filter((v) => !names.has(v.name)), ...answers]);
                preview([]);
                say('Answers applied. Review before saving.');
              }}
            >
              Apply reviewed answers
            </button>
          </>
        )}
      </fieldset>
      <p role="status">{error}</p>
    </details>
  );
}
