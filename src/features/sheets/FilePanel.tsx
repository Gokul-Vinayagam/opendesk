import { useWords } from '../../lib/locale';
import { escapeXml } from '../converter/xml';
import { useState, useMemo } from 'react';
import { downloadFile, putFile } from '../../lib/storage';
import { sheetTask } from './client';
import { sheetPdf, printHtml } from './printing';
import type { Output } from '../converter/types';
import { rangeOf, type Book, type Sheet, type Results } from './model';
export default function FilePanel({
  showPreview,
  book,
  sheet,
  values,
  busy,
  run,
  update,
}: {
  showPreview?: boolean;
  book: Book;
  sheet: Sheet;
  values: Results;
  busy: boolean;
  run: (fn: (signal: AbortSignal) => Promise<void>) => void;
  update: (fn: (s: Sheet) => Sheet) => void;
}) {
  const [format, setFormat] = useState('xlsx'),
    [formulas, setFormulas] = useState(false),
    [valuesOnly, setValuesOnly] = useState(false),
    [message, setMessage] = useState(''),
    [visible, setVisible] = useState(!!showPreview);
  const t = useWords(),
    [linked, enable] = useState(false);
  const [draft, setDraft] = useState<string>();
  const { preview, error } = useMemo(() => {
    if (!visible || busy || draft !== undefined) return {};
    try {
      return {
        preview:
          '<header>' +
          escapeXml(sheet.paper?.header ?? book.name) +
          '</header>' +
          printHtml(sheet, values) +
          '<footer>' +
          escapeXml(sheet.paper?.footer ?? '') +
          '</footer>',
      };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Cannot render preview.' };
    }
  }, [visible, sheet, values, busy, draft, book.name]);
  const exportFiles = () =>
    run(async (signal) => {
      setMessage('Building export…');
      let outputs: Output[];
      if (format === 'pdf') {
        const result = await sheetPdf(book, sheet, values, signal, setMessage);
        outputs = [{ name: book.name + '-' + sheet.name + '.pdf', blob: result.blob }];
      } else
        outputs = await sheetTask<Output[]>(
          {
            mode: 'export',
            book,
            format,
            formulaText: formulas,
            valuesOnly: format === 'xlsx' && linked ? false : valuesOnly,
            linked: format === 'xlsx' && linked,
          },
          signal,
        );
      for (const output of outputs) {
        signal.throwIfAborted();
        const file = {
          id: crypto.randomUUID(),
          name: output.name,
          blob: output.blob,
          type: output.blob.type,
          size: output.blob.size,
          updatedAt: Date.now(),
          starred: false,
        };
        await putFile(file);
        downloadFile(file);
      }
      setMessage('Export saved as ' + outputs.length + ' separate file(s). Original unchanged.');
    });
  return (
    <section className="sheets-panel">
      <section>
        <h3>Export a copy</h3>
        <label>
          Workbook export format
          <select value={format} onChange={(e) => setFormat(e.target.value)}>
            {['xlsx', 'xls', 'ods', 'csv', 'tsv', 'json', 'opensheet', 'pdf'].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        {format === 'xlsx' && book.sheets.some((s) => s.pivot) && (
          <>
            <label>
              <input type="checkbox" checked={linked} onChange={(e) => enable(e.target.checked)} />
              {t('Export refreshable PivotTables')}
            </label>
            <p>
              Includes cached source rows in the file. Use one row field, an optional column field
              (each all text or all numbers) and a separate numeric field with sum, count, numeric
              count, average, minimum, maximum, product, sample or population variance or standard
              deviation. Sum and count also support percentages of each row, column or grand total.
              Sorting is saved as the displayed item order. Remove filters and groupings first.
              Leave unchecked for static summaries.
            </p>
          </>
        )}
        {format === 'xls' && (
          <label>
            <input
              type="checkbox"
              checked={valuesOnly}
              onChange={(e) => setValuesOnly(e.target.checked)}
            />
            Export calculated values only (removes formulas from the copy)
          </label>
        )}
        {['csv', 'tsv'].includes(format) && (
          <label>
            <input
              type="checkbox"
              checked={formulas}
              onChange={(e) => setFormulas(e.target.checked)}
            />
            Export formula expressions
          </label>
        )}
        <button disabled={busy || draft !== undefined} onClick={exportFiles}>
          Export workbook
        </button>
        <p role="status">{message}</p>
        <p>
          OpenDesk and JSON retain all editor features. XLSX exports values, formulas, cell styles,
          comments, merges, validation, comparison fills, print setup and frozen panes. Pivot sheets
          export as values unless refreshable PivotTables are selected. Keep the native file for
          pivot links, attachments, images, grouping and charts. XLS/ODS retain supported cell
          data/formulas with reduced formatting. CSV/TSV creates one file per sheet and escapes
          potentially executable text. PDF exports the active sheet's print area.
        </p>
      </section>
      <section>
        <h3>Print and PDF setup</h3>
        <label>
          Print area
          <input
            placeholder="Used cells"
            value={draft ?? sheet.printArea}
            disabled={sheet.protected}
            aria-invalid={draft !== undefined}
            onChange={(e) => {
              const printArea = e.currentTarget.value.toUpperCase();
              try {
                if (printArea) rangeOf(printArea);
              } catch {
                setDraft(printArea);
                return;
              }
              setDraft(undefined);
              setVisible(false);
              update((s) => ({ ...s, printArea }));
            }}
          />
        </label>
        <label>
          <input
            type="checkbox"
            disabled={sheet.protected}
            checked={sheet.landscape}
            onChange={(e) => update((s) => ({ ...s, landscape: e.target.checked }))}
          />
          Landscape
        </label>
        {draft !== undefined && (
          <p role="alert">Enter a range such as A1:D10. Your previous print area is still saved.</p>
        )}
        <button disabled={busy || draft !== undefined} onClick={() => setVisible(!visible)}>
          {visible ? 'Hide preview' : 'Print preview'}
        </button>
        {error && <p role="alert">{error}</p>}
        {preview && (
          <>
            <div className="sheet-print-preview" dangerouslySetInnerHTML={{ __html: preview }} />
            <button
              onClick={() => {
                const frame = document.createElement('iframe');
                frame.title = 'Workbook print';
                frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
                document.body.append(frame);
                const doc = frame.contentDocument!;
                doc.open();
                doc.write(
                  '<!doctype html><html><head><meta charset="utf-8"><style>@page{size:' +
                    (sheet.paper?.size ?? 'A4') +
                    ' ' +
                    (sheet.landscape ? 'landscape' : 'portrait') +
                    ';margin:' +
                    (sheet.paper?.margin ?? 15) +
                    'mm}body{font-family:sans-serif}tr{break-inside:avoid}</style></head><body>' +
                    preview +
                    '</body></html>',
                );
                doc.close();
                frame.contentWindow?.focus();
                frame.contentWindow?.print();
                setTimeout(() => frame.remove(), 60000);
              }}
            >
              Print worksheet
            </button>
          </>
        )}
      </section>
    </section>
  );
}
