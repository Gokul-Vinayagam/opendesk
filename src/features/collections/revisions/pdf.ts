import { PDFDocument, PDFName, PDFSignature, PDFTextField } from 'pdf-lib';
import { fillFields } from '../../pdf/formFields';
import { applyReplacement } from '../../pdf/replaceContent';
import type { Revision } from './rules';

export async function revisePdf(blob: Blob, edit: Revision) {
  const doc = await PDFDocument.load(new Uint8Array(await blob.arrayBuffer()));
  if (
    doc.catalog.has(PDFName.of('Perms')) ||
    doc.catalog.getAcroForm()?.dict.has(PDFName.of('XFA'))
  )
    throw Error('Permission-controlled or XFA PDF skipped.');
  const fields = doc.getForm().getFields();
  if (fields.some((f) => f instanceof PDFSignature))
    throw Error('PDF with signature fields skipped.');
  const { mode, forms, find, value, whole } = edit.rules;
  if (forms) {
    const values = [];
    for (const f of fields) {
      if (
        !(f instanceof PDFTextField) ||
        f.isReadOnly() ||
        f.isPassword() ||
        f.isFileSelector() ||
        f.isRichFormatted()
      )
        continue;
      const name = f.getName(),
        before = f.getText() ?? '',
        value = edit.line(before, name);
      if (before === value) continue;
      if (f.isRequired() && !value.trim()) throw Error('Cannot clear a required field.');
      values.push({ name, value });
    }
    fillFields(doc, values);
  } else {
    if (mode !== 'single' || whole || !value)
      throw Error('PDF pages require one literal pair without whole-word matching.');
    const summary = await applyReplacement(doc, {
      kind: 'text',
      page: 0,
      pages: doc.getPageIndices(),
      find,
      text: value,
      all: true,
      partial: true,
    });
    edit.count = Number.parseInt(summary, 10);
    edit.samples.push({ where: summary.slice(0, 240), before: find, after: value });
  }
  return edit.count
    ? new Blob(
        [(await doc.save({ updateFieldAppearances: false })).slice().buffer as ArrayBuffer],
        { type: 'application/pdf' },
      )
    : undefined;
}
