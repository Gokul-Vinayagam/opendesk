import { PDFDocument, PDFName, PDFSignature, PDFTextField } from 'pdf-lib';
import { fillFields, readFields } from '../../pdf/formFields';
import type { FormValue } from '../../pdf/studioTypes';
import { Review, type Job } from './plan';

async function read(blob: Blob) {
  const doc = await PDFDocument.load(new Uint8Array(await blob.arrayBuffer()), {
    updateMetadata: false,
  });
  if (
    doc.catalog.has(PDFName.of('Perms')) ||
    doc.catalog.getAcroForm()?.dict.has(PDFName.of('XFA'))
  )
    throw Error('Permission-controlled and XFA files cannot be combined.');
  const form = doc.getForm();
  const hidden = new Set<string>();
  for (const f of form.getFields()) {
    if (f instanceof PDFSignature) throw Error('PDF with signature fields skipped.');
    if (f instanceof PDFTextField && (f.isPassword() || f.isFileSelector() || f.isRichFormatted()))
      hidden.add(f.getName());
  }
  const fields = readFields(doc).filter((f) => f.kind !== 'unsupported' && !hidden.has(f.name));
  return { doc, fields, hasForm: form.getFields().length > 0 };
}
function file(data: Uint8Array) {
  return new Blob([data.slice().buffer as ArrayBuffer], { type: 'application/pdf' });
}
export async function pdf(job: Job) {
  const r = new Review(job);
  const a = await read(job.left),
    b = await read(job.right);
  if (a.hasForm || b.hasForm) {
    const updates: FormValue[] = [];
    const fields = new Map(b.fields.map((f) => [f.name, f]));
    for (const f of a.fields) {
      const other = fields.get(f.name);
      if (!other || f.readOnly || other.kind !== f.kind) continue;
      const before = JSON.stringify(f.value),
        after = JSON.stringify(other.value);
      if (before === after || !r.add(f.name, before, after)) continue;
      const value = other.value;
      if (
        f.required &&
        (typeof value === 'string' ? !value.trim() : Array.isArray(value) ? !value.length : !value)
      )
        throw Error('Keep a value in ' + f.name + '.');
      if (f.kind === 'radio' && typeof value === 'string' && value && !f.options.includes(value))
        throw Error('Option unavailable for ' + f.name + '.');
      updates.push({ name: f.name, value });
    }
    fillFields(a.doc, updates);
    return r.result(
      'Compare supported fields with matching names and types. The workspace pages stay intact. Check answers before sharing.',
      job.chosen ? file(await a.doc.save({ updateFieldAppearances: false })) : undefined,
    );
  }
  const count = a.doc.getPageCount();
  if (count !== b.doc.getPageCount() || count > 200)
    throw Error('Page review needs two PDFs with the same page count, up to 200.');
  for (const { doc } of [a, b]) {
    if (
      ['StructTreeRoot', 'OCProperties', 'Outlines', 'Names'].some((k) =>
        doc.catalog.has(PDFName.of(k)),
      ) ||
      doc.getPages().some((p) => p.node.Annots()?.size() || p.node.has(PDFName.of('AA')))
    )
      throw Error('Use PDF Studio for annotated, tagged, layered or bookmarked PDFs.');
  }
  const target = await PDFDocument.create();
  const label = (doc: PDFDocument, i: number) => {
    const page = doc.getPage(i);
    return (
      Math.round(page.getWidth()) +
      ' × ' +
      Math.round(page.getHeight()) +
      ' pt · ' +
      page.getRotation().angle +
      '°'
    );
  };
  const use: number[] = [];
  for (let i = 0; i < count; i++)
    if (r.add('Page ' + (i + 1), label(a.doc, i), label(b.doc, i), ['page'])) use.push(i);
  if (job.chosen) {
    const current = a.doc.getPageIndices().filter((i) => !r.selected.has(i));
    const x = await target.copyPages(a.doc, current),
      y = await target.copyPages(b.doc, use);
    let left = 0,
      right = 0;
    for (let i = 0; i < count; i++) target.addPage(r.selected.has(i) ? y[right++] : x[left++]);
  }
  return {
    ...r.result(
      'All page positions are shown, including identical pages. Each choice replaces a whole page in a new PDF. Document properties are omitted. This is unsafe for redaction.',
      job.chosen ? file(await target.save()) : undefined,
    ),
    pages: true,
  };
}
