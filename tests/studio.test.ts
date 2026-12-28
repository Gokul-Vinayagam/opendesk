import { replaceContent } from '../src/features/pdf/replaceContent';
import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { PDFDocument, PDFDict, PDFName, PDFRawStream, decodePDFRawStream, degrees } from 'pdf-lib';
import { readFields, fillFields } from '../src/features/pdf/formFields';
import { newMark, type MarkKind } from '../src/features/pdf/studioTypes';
import { paintMarks } from '../src/features/pdf/paintMarks';
import { bounds } from '../src/features/pdf/raster';
import { transformPdf } from '../src/features/pdf/operations';
describe('PDF Studio export safeguards', () => {
  it('updates supported fields and retains untouched and read-only values across rotation', async () => {
    const doc = await PDFDocument.create(),
      page = doc.addPage(),
      form = doc.getForm();
    const title = form.createTextField('Name');
    title.setText('Original');
    title.addToPage(page);
    const lock = form.createTextField('Locked');
    lock.setText('Keep');
    lock.addToPage(page);
    lock.enableReadOnly();
    form.createCheckBox('Confirm').addToPage(page);
    const choice = form.createRadioGroup('Choice');
    choice.addOptionToPage('A', page);
    choice.addOptionToPage('B', page);
    const list = form.createDropdown('List');
    list.addOptions(['One', 'Two']);
    list.addToPage(page);
    expect(() => fillFields(doc, [{ name: 'Locked', value: 'Changed' }])).toThrow(/read-only/);
    fillFields(doc, [
      { name: 'Confirm', value: true },
      { name: 'Choice', value: 'B' },
      { name: 'List', value: ['Two'] },
    ]);
    const data = (await doc.save()).slice().buffer as ArrayBuffer;
    const [out] = await transformPdf(data, {
      kind: 'arrange',
      pages: [{ index: 0, rotation: 90 }],
    });
    const reopened = await PDFDocument.load(out);
    expect(reopened.getPage(0).getRotation().angle).toBe(90);
    expect(Object.fromEntries(readFields(reopened).map((f) => [f.name, f.value]))).toEqual({
      Name: 'Original',
      Locked: 'Keep',
      Choice: 'B',
      Confirm: true,
      List: ['Two'],
    });
    await expect(
      transformPdf(data, { kind: 'split', mode: { kind: 'extract', pages: [0] } }),
    ).rejects.toThrow(/form data/);
  });
  it('writes vector paths and text for cropped and rotated pages', async () => {
    const doc = await PDFDocument.create();
    const p = doc.addPage([500, 600]);
    p.setCropBox(30, 40, 400, 500);
    p.setRotation(degrees(90));
    const kinds: MarkKind[] = [
      'highlight',
      'underline',
      'strike',
      'note',
      'text',
      'stamp',
      'rectangle',
      'ellipse',
      'line',
      'arrow',
      'ink',
    ];
    await paintMarks(
      doc,
      kinds.map((k) => ({
        ...newMark(k, 0),
        text: 'AB',
        points: [
          { x: 0, y: 0 },
          { x: 1, y: 1 },
        ],
      })),
    );
    const saved = await PDFDocument.load(await doc.save());
    const stream = saved.context
      .enumerateIndirectObjects()
      .flatMap(([, v]) =>
        v instanceof PDFRawStream
          ? [Buffer.from(decodePDFRawStream(v).decode()).toString('latin1')]
          : [],
      )
      .join('');
    expect(stream).toContain('0 1 -1 0 400 0 cm');
    expect(stream).toContain('1 0 0 1 30 40 cm');
    expect(stream).toContain('<4142> Tj');
    expect(stream).toMatch(/\bl\b/);
  });
  it('rejects redaction in ordinary exports and rounds covered pixels outward', async () => {
    const mark = newMark('redact', 0);
    expect(bounds({ ...mark, x: 0.101, y: 0.102, width: 0.103, height: 0.105 }, 100, 100)).toEqual({
      left: 10,
      top: 10,
      width: 11,
      height: 11,
    });
    expect(() => bounds({ ...mark, x: NaN }, 300, 500)).toThrow();
    expect(() => bounds({ ...mark, x: 0.99 }, 300, 500)).toThrow();
    await expect(paintMarks(await PDFDocument.create(), [mark])).rejects.toThrow(/sanitized/);
  });
});

it('replaces a simple text operation and refuses wider or ambiguous runs', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage();
  page.drawText('BEFORE');
  const input = async () => (await doc.save()).slice().buffer as ArrayBuffer;
  const task = { kind: 'text' as const, page: 0, find: 'BEFORE', text: 'AFTER' };
  const changed = await PDFDocument.load(await replaceContent(await input(), task));
  expect(changed.getPageCount()).toBe(1);
  await expect(
    replaceContent(await input(), { ...task, text: 'Far too long to fit' }),
  ).rejects.toThrow();
  const duplicate = await PDFDocument.create();
  const another = duplicate.addPage();
  another.drawText('BEFORE');
  another.drawText('BEFORE');
  await expect(
    replaceContent((await duplicate.save()).slice().buffer as ArrayBuffer, task),
  ).rejects.toThrow();
});
it('replaces a single page image without touching a shared original', async () => {
  const doc = await PDFDocument.create();
  const img = await doc.embedPng(new Uint8Array(await readFile('public/icon-192.png')));
  for (let i = 0; i < 2; i++) doc.addPage().drawImage(img);
  const data = await replaceContent((await doc.save()).slice().buffer as ArrayBuffer, {
    kind: 'image',
    image: 'data:image/png;base64,' + (await readFile('public/icon-512.png')).toString('base64'),
    page: 0,
  });
  const changed = await PDFDocument.load(data);
  expect(
    changed.getPages().map((page) => {
      const image = page.node.Resources()?.lookup(PDFName.of('XObject'));
      if (!(image instanceof PDFDict)) throw Error();
      const stream = changed.context.lookup(image.values()[0]);
      if (!(stream instanceof PDFRawStream)) throw Error();
      return Number(stream.dict.get(PDFName.of('Width'))?.toString());
    }),
  ).toEqual([512, 192]);
});
it('updates every matching substring in a shared content stream on just the selected page', async () => {
  const doc = await PDFDocument.create(),
    page = doc.addPage();
  page.drawText('BEFORE BEFORE');
  page.drawText('BEFORE');
  const task = {
    kind: 'text' as const,
    page: 0,
    find: 'FORE',
    text: 'AT',
    partial: true,
    all: true,
  };
  const output = await PDFDocument.load(
    await replaceContent((await doc.save()).slice().buffer as ArrayBuffer, task),
  );
  const refs = output.getPage(0).node.lookup(PDFName.of('Contents'));
  if (!refs || !('asArray' in refs) || typeof refs.asArray !== 'function')
    throw Error('No streams');
  const data = (refs.asArray() as PDFName[])
    .map((ref) =>
      new TextDecoder().decode(
        decodePDFRawStream(output.context.lookup(ref) as PDFRawStream).decode(),
      ),
    )
    .join();
  expect(data.match(/42454154/g)).toHaveLength(3);
});
