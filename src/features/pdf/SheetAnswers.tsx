import TableSource from '../workbench/TableSource';
import { incomingRows } from '../workbench/incoming';
import { formRows } from './formRows';
import BatchDownload from './BatchDownload';
import { prepareBatch } from './formBatch';
import { useWords } from '../../lib/locale';
import { useState } from 'react';
import { getFile, listCards, type FileInfo } from '../../lib/storage';
import type { Studio } from './useStudio';
import type { FormField, FormValue } from './studioTypes';
import { answersFromRow } from './formData';
export default function SheetAnswers({ s, fields }: { s: Studio; fields: FormField[] }) {
  const t = useWords(),
    [multi, toggle] = useState(false),
    [end, last] = useState(3),
    [batch, review] = useState<FormValue[][]>([]);
  const [sheet, select] = useState(''),
    [header, setHeader] = useState(1),
    [sheets, listSheets] = useState<{ id: string; name: string }[]>([]),
    [files, list] = useState<FileInfo[]>([]),
    [id, pick] = useState(''),
    [row, choose] = useState(2),
    [busy, lock] = useState(false),
    [error, say] = useState(''),
    [answers, preview] = useState<FormValue[]>([]);
  const [direct, markDirect] = useState(false);
  function applyRows(rows: string[][]) {
    const data = formRows(s.fields ?? [], rows, s.blob.size);
    review(data);
    markDirect(true);
    preview([]);
    say('Review the imported rows below. Copies are numbered from row 2.');
  }
  async function load() {
    lock(true);
    say('');
    review([]);
    preview([]);
    try {
      const file = await getFile(id);
      if (!file || file.size > 30000000) throw Error('Choose a saved workbook up to 30 MB.');
      const { readNative } = await import('../sheets/validate');
      const { sheetTask } = await import('../sheets/client');
      const book = readNative(await file.blob.text());
      listSheets(book.sheets.map(({ id, name }) => ({ id, name })));
      const page = sheet ? book.sheets.find((s) => s.id === sheet) : book.sheets[0];
      if (!page) {
        select('');
        throw Error('Worksheet changed. Choose another worksheet.');
      }
      select(page.id);
      if (!sheets.length && book.sheets.length > 1) {
        say('Choose a worksheet, then preview answers.');
        return;
      }
      const { values } = await sheetTask<{ values: import('../sheets/model').Results }>(
        { mode: 'calculate', book },
        new AbortController().signal,
      );
      if (multi) {
        const rows = prepareBatch(s.fields ?? [], values[page.id], header, row, end);
        if (s.blob.size * rows.length > 64000000)
          throw Error('Choose fewer rows. Batch limit is 64 MB.');
        markDirect(false);
        review(rows);
        return;
      }
      preview(answersFromRow(fields, values[page.id], row, header));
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
        Choose the worksheet and rows to read. The header must contain exact field names. Blank
        cells leave answers unchanged. Use Yes or No for checkboxes and separate multiple choices
        with |.
      </p>
      <fieldset disabled={busy}>
        <label>
          Answers workbook
          <select
            value={id}
            onChange={(e) => {
              pick(e.target.value);
              listSheets([]);
              select('');
              review([]);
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
        {sheets.length > 0 && (
          <label>
            Answers worksheet
            <select
              value={sheet}
              onChange={(e) => {
                select(e.target.value);
                review([]);
                preview([]);
                say('');
              }}
            >
              {sheets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Header row
          <input
            type="number"
            min={1}
            max={49999}
            value={header}
            onChange={(e) => {
              setHeader(+e.target.value);
              review([]);
              preview([]);
            }}
          />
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
              review([]);
              preview([]);
            }}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={multi}
            onChange={(e) => {
              toggle(e.target.checked);
              review([]);
              preview([]);
            }}
          />
          Create a ZIP of filled PDFs
        </label>
        {multi && (
          <>
            <p>
              Use a blank form without pending edits. Each row creates a separate PDF. Review all
              values before downloading. Files contain personal information and are unencrypted.
            </p>
            <label>
              Last answer row (up to 50 copies)
              <input
                type="number"
                min={row}
                max={Math.min(row + 49, 50000)}
                value={end}
                onChange={(e) => {
                  last(+e.target.value);
                  review([]);
                  preview([]);
                }}
              />
            </label>
          </>
        )}
        <button disabled={!id} onClick={() => void load()}>
          {multi
            ? t('Review batch')
            : sheets.length
              ? 'Preview answers'
              : 'Load worksheets and preview'}
        </button>
        {multi && (
          <>
            <p>
              Or load a separate table with exact editable field names in the first row and up to 50
              records. Use | between multiple selections.
            </p>
            <TableSource load={(v) => applyRows(incomingRows(v.raw, v.csv))} />
          </>
        )}
        {!!batch.length && multi && (
          <BatchDownload apply={applyRows} s={s} row={direct ? 2 : row} batch={batch} say={say} />
        )}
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
                review([]);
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
