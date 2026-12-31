import { it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { native } from '../src/features/workbench/review/native';
import { pdf } from '../src/features/workbench/review/pdf';
import { readWriter, paragraph, defaultSetup } from '../src/features/writer/model';
import { deck, item, readDeck } from '../src/features/slides/model';
import { blankBook } from '../src/features/sheets/model';
import { readNative } from '../src/features/sheets/validate';
import { buildPivot } from '../src/features/sheets/pivot';
import { calculate } from '../src/features/sheets/formulas';
import { syncCheck } from '../src/features/workbench/syncCheck';
import { digest } from '../src/features/workbench/snapshot';
import { createTextFile, putFile, getFile } from '../src/lib/storage';
import { retrieve, snapshots } from '../src/lib/recovery';
import { applyExtension } from '../src/features/workbench/extensions';
import { translatePatterns } from '../src/features/workbench/patternTranslation';
import { projectLines } from '../src/features/workbench/projectText';
import { prepareProject } from '../src/features/workbench/templateFile';
const json = (data: unknown) => new Blob([JSON.stringify(data)]);
const job = { id: 'merged', name: 'Reviewed', chosen: [0] };
it('uses incoming styled paragraphs selectively and keeps the other workspace blocks', async () => {
  const a = {
    id: 'x',
    name: 'Draft',
    setup: defaultSetup,
    version: 1,
    body: { type: 'doc', content: [paragraph('Price 1'), paragraph('Stay')] },
  };
  const strong = {
    type: 'paragraph',
    content: [{ type: 'text', text: 'Price 2', marks: [{ type: 'bold' }] }],
  };
  const b = { ...a, body: { type: 'doc', content: [strong, paragraph('Different')] } };
  const result = await native({ ...job, ext: 'opendoc', left: json(a), right: json(b) });
  expect(result.items).toHaveLength(2);
  expect(result.items[0].flags).toContain('numbers');
  expect(readWriter(await result.blob!.text())).toMatchObject({
    id: 'merged',
    body: { content: [strong, paragraph('Stay')] },
  });
});
it('retains formulas and cell styles, ignores protected sheets and refreshes summaries', async () => {
  const a = blankBook(),
    s = a.sheets[0];
  s.cells = {
    A1: { input: 'Name' },
    B1: { input: 'Qty' },
    A2: { input: 'ABC' },
    B2: { input: '2' },
  };
  a.sheets.push(
    buildPivot(
      a,
      {
        source: s.id,
        range: 'A1:B2',
        row: 0,
        value: 1,
        metric: 'sum',
        totals: true,
        order: 'source',
        filtered: false,
        share: 'value',
      },
      calculate(a),
    ),
  );
  const b = structuredClone(a);
  b.sheets[0].cells.B2 = { input: '=2+3', style: { bold: true } };
  b.sheets[1].cells.B2.input = '99';
  const result = await native({ ...job, ext: 'opensheet', left: json(a), right: json(b) });
  expect(result.items).toHaveLength(1);
  expect(result.items[0].flags).toContain('formula');
  const book = readNative(await result.blob!.text());
  expect(book.sheets[0].cells.B2).toEqual(b.sheets[0].cells.B2);
  expect(book.sheets[1].cells.B2.input).toBe('5');
});
it('retains slide design, selective notes and fills table template fields', async () => {
  const a = deck('First'),
    b = structuredClone(a);
  b.slides[0].background = '#abcd00';
  b.slides[0].notes = 'Show this';
  const table = item('table');
  table.rows![0][0] = '{{Team}}';
  b.slides[0].items.push(table);
  const result = await native({ ...job, ext: 'openslides', left: json(a), right: json(b) });
  const copy = readDeck(await result.blob!.text());
  expect(copy.slides[0]).toEqual(b.slides[0]);
  const src = { name: 'sample.openslides', blob: result.blob! };
  expect(await projectLines(src, true)).toContain('{{Team}}');
  const filled = await prepareProject(src, 'Copy', false, new Map([['Team', 'South']]));
  if (filled.kind !== 'slides') throw Error();
  expect(filled.data.slides[0].items[1].rows![0][0]).toBe('South');
});
it('applies OCR only to the same source, page, line geometry and recognition', async () => {
  const a = {
    version: 1,
    id: 'x',
    languages: ['eng'],
    pages: [
      {
        id: '1',
        source: 'scan',
        number: 1,
        lines: [{ text: 'O1', original: 'O1', box: { x0: 2 } }],
      },
    ],
  };
  const b = structuredClone(a);
  b.pages[0].lines[0].text = '01';
  const review = () => native({ ...job, ext: 'ocr', left: json(a), right: json(b) });
  expect(JSON.parse(await (await review()).blob!.text()).pages).toEqual(b.pages);
  b.pages[0].lines[0].box.x0 = 42;
  await expect(review()).rejects.toThrow(/Review/);
});
async function makePdf(width: number, forms = false) {
  const doc = await PDFDocument.create(),
    page = doc.addPage([width, 600]);
  doc.addPage([width, 500]);
  if (forms) {
    for (const name of ['contact', 'password', 'locked']) {
      const f = doc.getForm().createTextField(name);
      f.addToPage(page);
      f.setText(String(width));
      if (name === 'password') f.enablePassword();
      if (name === 'locked') f.enableReadOnly();
    }
  }
  return new Blob([(await doc.save()).slice().buffer as ArrayBuffer]);
}
it('selects PDF pages by position without rasterizing the other pages', async () => {
  const merged = await pdf({
    ...job,
    ext: 'pdf',
    left: await makePdf(200),
    right: await makePdf(400),
  });
  const doc = await PDFDocument.load(new Uint8Array(await merged.blob!.arrayBuffer()));
  expect(doc.getPages().map((p) => p.getWidth())).toEqual([400, 200]);
});
it('brings across selected PDF answers without including passwords or read-only fields', async () => {
  const result = await pdf({
    ...job,
    ext: 'pdf',
    left: await makePdf(200, true),
    right: await makePdf(400, true),
  });
  expect(result.items.map((i) => i.where)).toEqual(['contact']);
  const doc = await PDFDocument.load(new Uint8Array(await result.blob!.arrayBuffer()));
  expect(doc.getForm().getTextField('contact').getText()).toBe('400');
  expect(doc.getForm().getTextField('password').getText()).toBe('200');
});
it('matches field templates in both directions and flags contradictory amounts', () => {
  const pairs = 'Invoice {{id}} for {{name}}|{{name}} का बिल {{id}}';
  expect(translatePatterns('Invoice 4 for Ami', pairs).result).toBe('Ami का बिल 4');
  expect(translatePatterns('Ami का बिल 4', pairs, true).result).toBe('Invoice 4 for Ami');
  expect(() => translatePatterns('A 1', 'A {{v}}|B {{n}}')).toThrow();
  expect(
    applyExtension('Due 3\nInfo\nDue 8', {
      name: 'Check',
      version: 1,
      steps: ['flag inconsistent numbers'],
    }),
  ).toBe('[1] Due 3\n[3] Due 8');
});
it('syncs only stable changes, keeps a checkpoint, stops on conflict or abort', async () => {
  const f = createTextFile('new.txt');
  const update = async (s: string) =>
    putFile({ ...f, blob: new Blob([s]), size: s.length, revision: crypto.randomUUID() });
  await update('one');
  let file = new File(['one'], f.name);
  let staged: Blob;
  const handle = {
    name: f.name,
    getFile: async () => file,
    createWritable: async () => ({
      write: async (b: Blob) => {
        staged = b;
      },
      close: async () => {
        file = new File([await staged.arrayBuffer()], f.name);
      },
      abort: async () => {},
    }),
  } as unknown as FileSystemFileHandle;
  const link = { id: f.id, base: await digest(file), handle };
  const c = new AbortController(),
    tick = (pending = '') => syncCheck(link, pending, c.signal);
  file = new File(['two'], f.name);
  const first = await tick();
  expect(first.pending).toBeTruthy();
  expect(await (await getFile(f.id))!.blob.text()).toBe('one');
  link.base = (await tick(first.pending)).base;
  expect(await (await getFile(f.id))!.blob.text()).toBe('two');
  expect(
    await (await retrieve((await snapshots()).find((x) => x.id === f.id)!.key)).blob.text(),
  ).toBe('one');
  await update('three');
  const pending = (await tick()).pending;
  await update('four');
  const changed = await tick(pending);
  expect(changed.pending).not.toBe(pending);
  link.base = (await tick(changed.pending)).base;
  expect(await digest(file)).toBe(await digest(new Blob(['four'])));
  file = new File(['five'], f.name);
  await update('six');
  await expect(tick()).rejects.toThrow(/Both copies/);
  c.abort();
  await expect(tick()).rejects.toMatchObject({ name: 'AbortError' });
});
import { choices } from '../src/features/workbench/review/proposals';
it('limits proposals to unique positions in the exact compared pair', () => {
  const raw = (items: number[]) => JSON.stringify({ version: 1, match: 'pair', items });
  expect(choices(raw([0, 2]), 'pair', 3)).toEqual([0, 2]);
  expect(() => choices(raw([0, 2]), 'another', 3)).toThrow();
  expect(() => choices(raw([0, 0]), 'pair', 3)).toThrow();
  expect(() => choices(raw([-1, 4]), 'pair', 3)).toThrow();
});
