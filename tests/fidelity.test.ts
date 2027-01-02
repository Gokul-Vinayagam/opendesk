import { expect, it } from 'vitest';
import { unzipSync } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import * as XLSX from 'xlsx';
import { blankBook } from '../src/features/sheets/model';
import { calculate } from '../src/features/sheets/formulas';
import { buildPivot } from '../src/features/sheets/pivot';
import { drillRows, reviewPivot } from '../src/features/sheets/pivotTrace';
import { importBook } from '../src/features/sheets/io';
import { deck, item } from '../src/features/slides/model';
import { pptxExport } from '../src/features/slides/pptxExport';
import { fromPptx } from '../src/features/slides/import';
import { cropStyle, validCrop } from '../src/features/slides/crop';
import { filledArchive } from '../src/features/pdf/formBatch';
import { auditTranslations } from '../src/features/workbench/memory';

it('keeps the crop with the right picture after PPTX export and reopening', async () => {
  const d = deck(),
    img = {
      ...item('image'),
      src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
    };
  const crop = { l: 20000, t: 5000, r: 30000, b: 0 };
  d.slides[0].items = [img, { ...img, id: crypto.randomUUID(), flipH: true, flipV: true, crop }];
  const result = fromPptx(unzipSync(new Uint8Array(await pptxExport(d))), 'Crop.pptx');
  expect(result.slides[0].items.map((o) => o.crop)).toEqual([undefined, crop]);
  expect(result.slides[0].items[1]).toMatchObject({ flipH: true, flipV: true });
  expect(result.slides[0].items[0].flipH).toBeFalsy();
  expect(cropStyle(crop)).toMatchObject({ width: '200%', left: '-40%' });
  expect(validCrop({ ...crop, r: 80000 })).toBe(false);
});
it('traces a pivot by category, other rows and grand total and refuses stale data', () => {
  const b = blankBook(),
    s = b.sheets[0];
  s.cells = {
    A1: { input: 'Group' },
    B1: { input: 'Value' },
    A2: { input: 'East' },
    B2: { input: '10' },
    A3: { input: 'West' },
    B3: { input: '4' },
    A4: { input: 'North' },
    B4: { input: '3' },
  };
  const p = buildPivot(
    b,
    {
      source: s.id,
      range: 'A1:B4',
      row: 0,
      value: 1,
      metric: 'sum',
      share: 'value',
      order: 'descending',
      top: 1,
      filtered: false,
      totals: true,
    },
    calculate(b),
  );
  b.sheets.push(p);
  const details = (cell: string) => drillRows(b, p.id, cell, calculate(b)).cells;
  expect(details('B2').B2.input).toBe('East');
  expect(
    reviewPivot(b, p.id, 'B3', calculate(b))
      .slice(1)
      .map((r) => r.slice(0, 2)),
  ).toEqual([
    ['3', 'West'],
    ['4', 'North'],
  ]);
  expect(details('B3').B2.input).toBe('West');
  expect(details('B3').B3.input).toBe('North');
  expect(details('B4').A4.input).toBe('4');
  s.cells.B2.input = '12';
  expect(() => details('B2')).toThrow(/Refresh/);
});
it('upgrades fixed matrix ranges only with matching recalculated bounds', () => {
  function load(ref: string) {
    const ws = XLSX.utils.aoa_to_sheet([
        [1, 2],
        [3, 4],
      ]),
      wb = XLSX.utils.book_new();
    XLSX.utils.sheet_set_array_formula(ws, ref, 'TRANSPOSE(A1:B2)');
    XLSX.utils.book_append_sheet(wb, ws, 'Matrix');
    return importBook(
      XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer,
      'fixed.xlsx',
    );
  }
  const book = load('D1:E2');
  expect(book.importWarnings?.join(' ')).toContain('dynamic arrays');
  expect(calculate(book)[book.sheets[0].id]).toMatchObject({ D1: 1, E1: 3, D2: 2, E2: 4 });
  expect(() => load('D1:E3')).toThrow(/dimensions/);
});
it('flattens filled copies without changing the source', async () => {
  const doc = await PDFDocument.create();
  doc.getForm().createTextField('Name').addToPage(doc.addPage());
  const original = (await doc.save()).slice().buffer;
  const out = await filledArchive(original, [[{ name: 'Name', value: 'A' }]], 2, true);
  const copy = await PDFDocument.load(unzipSync(new Uint8Array(out))['form-row-2.pdf']);
  expect(copy.getForm().getFields()).toHaveLength(0);
  expect(copy.getPage(0).node.Contents()).toBeDefined();
  expect((await PDFDocument.load(original)).getForm().getFields()).toHaveLength(1);
});
it('groups untranslated cells without conflating different case', () => {
  expect(auditTranslations('A\tB\nB\ta', 'A|one').result).toBe(
    '1 matched · 3 untranslated · 2 unique gaps\nRow 1, cell 2 · 2× · B\nRow 2, cell 2 · 1× · a',
  );
});
import { filterRows } from '../src/features/workbench/sharedGrid';
import { csvCopy } from '../src/lib/csvCopy';
import { recoverFile } from '../src/features/workbench/recoverFile';
import { getFile, createTextFile } from '../src/lib/storage';
import { saveBook } from '../src/features/sheets/model';
import { readNative } from '../src/features/sheets/validate';
import { projectType, type OcrProject } from '../src/features/ocr/types';
import { getAsset } from '../src/features/ocr/assets';
it('keeps filtered exports local, preserves headers and quotes formulas and delimiters', () => {
  const rows = [['Name'], ['A10', ' =1'], ['a2', '"Hi",'], ['B1', '-10']];
  expect(csvCopy(filterRows(rows, 0, 'a', true, 1))).toBe(
    '\ufeff"Name",""\r\n"a2","""Hi"","\r\n"A10","\' =1"',
  );
  expect(rows[1][0]).toBe('A10');
});
it('restores a template copy without overwriting an edited workbook', async () => {
  const book = blankBook();
  book.sheets[0].cells.A1 = { input: '{{Name}}' };
  const file = await saveBook(book);
  book.sheets[0].cells.A1.input = 'Changed';
  await saveBook(book, file);
  const copy = await recoverFile([file], file.id, 'Copy', false, 'Name=Second');
  expect(copy.id).not.toBe(file.id);
  expect(readNative(await copy.blob.text()).sheets[0].cells.A1.input).toBe('Second');
  expect(readNative(await (await getFile(file.id))!.blob.text()).sheets[0].cells.A1.input).toBe(
    'Changed',
  );
});
it('restores isolated OCR assets, deduplicates shared images and rejects missing sources', async () => {
  const file = { ...createTextFile('test.ocr'), type: projectType };
  file.blob = new Blob([
    JSON.stringify({
      version: 1,
      id: file.id,
      pages: [{ source: 'abc', image: 'abc' }],
      languages: ['eng'],
    }),
  ]);
  const asset = { ...createTextFile(), id: 'ocr-asset.abc', blob: new Blob(['raw']) };
  await expect(recoverFile([file], file.id, 'Copy')).rejects.toThrow(/Missing OCR/);
  const copy = await recoverFile([file, asset], file.id, 'Copy');
  const doc = JSON.parse(await copy.blob.text()) as OcrProject;
  expect(doc.id).toBe(copy.id);
  expect(doc.pages[0].source).toBe(doc.pages[0].image);
  expect(doc.pages[0].source).not.toBe('abc');
  expect(await (await getAsset(doc.pages[0].source)).text()).toBe('raw');
});
import { createElement } from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react';
import { putFile } from '../src/lib/storage';
import Watch from '../src/features/workbench/Watch';
import { openBackup } from '../src/lib/protectedBackup';
import { unpackLibrary } from '../src/lib/backup';
it('blocks a mismatched folder passphrase and produces a recoverable protected package', async () => {
  const file = createTextFile('Report.txt');
  await putFile(file);
  const saved: Blob[] = [];
  const password = 'correct horse notebook';
  const ui = render(
    createElement(Watch, {
      id: file.id,
      list: [],
      save: async (_name: string, data: Blob) => {
        saved.push(data);
        return 'ok';
      },
    }),
  );
  try {
    fireEvent.click(ui.getByLabelText(/Save one portable backup/));
    const start = ui.getByLabelText(/Automatically back up/);
    fireEvent.change(ui.getByLabelText(/Folder backup passphrase/), {
      target: { value: password },
    });
    expect(start).toBeDisabled();
    fireEvent.change(ui.getByLabelText(/Repeat folder passphrase/), {
      target: { value: password },
    });
    fireEvent.click(start);
    await waitFor(() => expect(saved).toHaveLength(1), { timeout: 8000 });
    await expect(openBackup(saved[0], '')).rejects.toThrow(/passphrase/);
    const entries = await unpackLibrary(await openBackup(saved[0], password));
    expect(entries.map((f) => f.id)).toEqual([file.id]);
  } finally {
    ui.unmount();
  }
}, 15000);
