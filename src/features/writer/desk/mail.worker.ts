import { readBook, inspectBook } from '../../converter/sheetData';
import { pack } from '../../converter/archive';
import { utils } from 'xlsx';
import { docxExport } from '../docxExport';
import { plainText, type WriterDocument } from '../model';
import { fillFields, mergeLine } from './merge';
self.onmessage = async ({
  data,
}: {
  data: { doc: WriterDocument; file: File; sheet?: string };
}) => {
  try {
    const { doc, file, sheet } = data;
    const suffix = file.name.toLowerCase().split('.').pop();
    if (!suffix || !['xlsx', 'csv', 'tsv', 'xls', 'ods'].includes(suffix) || file.size > 5000000)
      throw Error('Choose a CSV, TSV, XLSX, XLS or ODS file up to 5 MB.');
    const book = readBook(
      await file.arrayBuffer(),
      suffix as 'xlsx' | 'csv' | 'tsv' | 'xls' | 'ods',
    );
    inspectBook(book);
    const name = sheet ?? book.SheetNames[0],
      tab = book.Sheets[name];
    const rect = utils.decode_range(tab['!ref'] ?? 'A1');
    if (rect.e.r - rect.s.r > 100 || rect.e.c - rect.s.c >= 100)
      throw Error('Use up to 100 rows of data and 100 columns per merge.');
    const [keys, ...rows] = utils.sheet_to_json<string[]>(tab, {
      raw: false,
      header: 1,
      defval: '',
      blankrows: false,
    });
    if (
      !keys ||
      keys.some((k) => !String(k).trim() || /[{}]/.test(k)) ||
      new Set(keys.map((k) => k.trim())).size !== keys.length ||
      !rows.length
    )
      throw Error('Use unique, nonempty headers followed by data rows.');
    if (!sheet) {
      self.postMessage({ result: { sheets: book.SheetNames, keys, count: rows.length } });
      return;
    }
    if (
      !/\{\{[^{}]+\}\}/.test(
        [
          plainText(doc.body),
          doc.setup.header,
          doc.setup.footer,
          doc.setup.first?.header,
          doc.setup.first?.footer,
          doc.setup.even?.header,
          doc.setup.even?.footer,
        ].join('\n'),
      )
    )
      throw Error('Add a field such as {{Name}} to your document first.');
    const files = [];
    let total = 0;
    for (const [i, row] of rows.entries()) {
      self.postMessage({ progress: 'Preparing letter ' + (i + 1) + ' of ' + rows.length });
      const values = new Map(keys.map((k, j) => [k.trim(), String(row[j] ?? '')]));
      const body = fillFields(doc.body, values);
      const setup = {
        ...doc.setup,
        first: doc.setup.first
          ? {
              ...doc.setup.first,
              header: mergeLine(doc.setup.first.header, values),
              footer: mergeLine(doc.setup.first.footer, values),
            }
          : undefined,
        even: doc.setup.even
          ? {
              ...doc.setup.even,
              header: mergeLine(doc.setup.even.header, values),
              footer: mergeLine(doc.setup.even.footer, values),
            }
          : undefined,
        header: mergeLine(doc.setup.header, values),
        footer: mergeLine(doc.setup.footer, values),
      };
      const blob = await docxExport({ ...doc, body, setup });
      total += blob.size;
      if (total > 64000000) throw Error('Split this merge into smaller batches. Limit 64 MB.');
      files.push({
        name: 'letter-' + String(i + 1).padStart(3, '0') + '.docx',
        data: new Uint8Array(await blob.arrayBuffer()),
      });
    }
    self.postMessage({ result: new Blob([pack(files).slice()], { type: 'application/zip' }) });
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : 'Cannot merge this data.' });
  }
};
