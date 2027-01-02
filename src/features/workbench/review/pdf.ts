import { PDFDocument, PDFName, PDFSignature, PDFTextField } from 'pdf-lib';
import { fillFields, readFields } from '../../pdf/formFields';
import type { FormValue, FormField } from '../../pdf/studioTypes';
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
function incompatible(f: FormField, value: FormValue['value']) {
  if (
    f.required &&
    (typeof value === 'string' ? !value.trim() : Array.isArray(value) ? !value.length : !value)
  )
    return 'required field';
  if (typeof value === 'string') {
    if (f.kind === 'radio' && value && !f.options.includes(value)) return 'option unavailable';
    if (f.kind === 'text' && f.maxLength !== undefined && value.length > f.maxLength)
      return 'too long';
    if (f.kind === 'text' && !f.multiline && /[\r\n]/.test(value)) return 'expected one line';
  }
  if (
    Array.isArray(value) &&
    ((!f.multi && value.length > 1) || value.some((v) => !f.options.includes(v)))
  )
    return 'unsupported selection';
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
      if (before === after) continue;
      const value = other.value;
      const warning = incompatible(f, value);
      if (!r.add(f.name, before, after, warning ? [warning] : [])) continue;
      if (warning)
        throw Error(
          'Check ' +
            f.name +
            ' · ' +
            warning +
            '. Keep the workspace answer or correct the source.',
        );
      updates.push({ name: f.name, value });
    }
    fillFields(a.doc, updates);
    return r.result(
      'Compare supported fields with matching names and types. The workspace pages stay intact. Check answers before sharing.',
      job.chosen ? file(await a.doc.save({ updateFieldAppearances: false })) : undefined,
    );
  }
  const leftCount = a.doc.getPageCount(),
    rightCount = b.doc.getPageCount();
  const count = Math.max(leftCount, rightCount);
  if (count > 200) throw Error('Review up to 200 pages per PDF.');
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
    if (
      r.add(
        'Page ' + (i + 1) + (i >= leftCount ? ' · Append' : i >= rightCount ? ' · Remove' : ''),
        i < leftCount ? label(a.doc, i) : '',
        i < rightCount ? label(b.doc, i) : '',
        ['page'],
      ) &&
      i < rightCount
    )
      use.push(i);
  if (job.chosen) {
    const current = a.doc.getPageIndices().filter((i) => !r.selected.has(i));
    if (!current.length && !use.length) throw Error('Keep at least one page.');
    const x = await target.copyPages(a.doc, current),
      y = await target.copyPages(b.doc, use);
    let left = 0,
      right = 0;
    for (let i = 0; i < count; i++) {
      if (r.selected.has(i)) {
        if (i < rightCount) target.addPage(y[right++]);
      } else if (i < leftCount) target.addPage(x[left++]);
    }
  }
  return {
    ...r.result(
      'All page positions are shown, including identical pages. Match by position. Selected trailing pages are appended or removed. Check page order after insertions. Document properties are omitted. This is unsafe for redaction.',
      job.chosen ? file(await target.save()) : undefined,
    ),
    pages: true,
  };
}
