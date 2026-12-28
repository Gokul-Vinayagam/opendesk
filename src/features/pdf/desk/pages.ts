import { PDFDocument, PDFPage, PDFName as N, PDFDict, degrees } from 'pdf-lib';
import { box, type Request } from './types';
import { decorate, insertObject, reject, bookmark } from './objects';

function guard(doc: PDFDocument) {
  const form = doc.catalog.getAcroForm();
  if (form && (form.getFields().length || form.dict.has(N.of('XFA'))))
    reject(
      'Flatten form fields in a copy first. Interactive fields cannot be carried through this operation.',
    );
}
async function arrange(doc: PDFDocument, r: Request) {
  guard(doc);
  const out = await PDFDocument.create();
  const indices = r.action === 'Reverse pages' ? r.pages.slice().reverse() : r.pages;
  const pages = await out.copyPages(doc, indices);
  for (const p of pages) out.addPage(p);
  return out;
}
async function collage(doc: PDFDocument, r: Request) {
  guard(doc);
  const out = await PDFDocument.create();
  const count = parseInt(r.kind) || 2;
  const columns = count === 9 ? 3 : 2,
    rows = count / columns;
  const w = count === 2 ? 842 : 595,
    h = count === 2 ? 595 : 842;
  for (const [i, n] of r.pages.entries()) {
    const src = doc.getPage(n);
    if (src.getRotation().angle % 360) reject('Use upright pages for a collage.');
    const dest = i % count === 0 ? out.addPage([w, h]) : out.getPages().at(-1)!;
    if (!src.node.Contents()) continue;
    const { x, y, width, height } = src.getCropBox();
    const img = await out.embedPage(src, { left: x, bottom: y, right: x + width, top: y + height });
    const scale = Math.min((w / columns - 14) / width, (h / rows - 14) / height);
    dest.drawPage(img, {
      x: (((i % columns) + 0.5) * w) / columns - (width * scale) / 2,
      y: h - ((Math.floor((i % count) / columns) + 0.5) * h) / rows - (height * scale) / 2,
      xScale: scale,
      yScale: scale,
    });
  }
  return out;
}
function resize(page: PDFPage, kind: string) {
  const [w, h] =
    kind === 'Letter'
      ? [612, 792]
      : kind === 'A3'
        ? [842, 1191]
        : kind === 'Legal'
          ? [612, 1008]
          : [595, 842];
  const old = page.getMediaBox();
  if (old.x || old.y || page.node.Annots()?.size())
    reject('Resize requires pages without annotations or offset media boxes.');
  const k = Math.min(w / old.width, h / old.height);
  page.scaleContent(k, k);
  page.translateContent((w - old.width * k) / 2, (h - old.height * k) / 2);
  page.setSize(w, h);
}
function toc(doc: PDFDocument, r: Request) {
  const labels = r.text.split('\n');
  const pages = doc.getPages();
  const total = Math.ceil(pages.length / 35);
  const ctx = doc.context;
  for (let i = 0; i < total; i++) {
    const page = doc.insertPage(i, [595, 842]);
    page.drawText('Contents', { x: 46, y: 780, size: 24 });
    pages.slice(i * 35, i * 35 + 35).forEach((target, j) => {
      const n = i * 35 + j,
        y = 740 - j * 19;
      page.drawText(labels[n]?.trim() || 'Page ' + (n + 1), { x: 46, y, size: 11 });
      page.drawText(String(total + n + 1), { x: 520, y, size: 11 });
      page.node.addAnnot(
        ctx.register(
          ctx.obj({
            Type: 'Annot',
            Subtype: 'Link',
            Rect: [40, y - 3, 550, y + 13],
            Dest: [target.ref, 'Fit'],
            Border: [0, 0, 0],
          }),
        ),
      );
    });
    if (i === 0) bookmark(doc, page, 'Contents');
  }
}
export async function makePdf(input: ArrayBuffer, r: Request) {
  let doc = await PDFDocument.load(input, { updateMetadata: false });
  const count = doc.getPageCount(),
    a = r.action;
  if (
    count > 2000 ||
    !r.pages.length ||
    r.pages.some((n) => !Number.isInteger(n) || n < 0 || n >= count)
  )
    reject('Choose up to 2,000 valid pages.');
  if (doc.catalog.getAcroForm()?.dict.has(N.of('XFA'))) reject('Dynamic forms are unsupported.');
  if (
    doc.context
      .enumerateIndirectObjects()
      .some(([, o]) => o instanceof PDFDict && o.has(N.of('ByteRange')))
  )
    reject('This PDF contains a signature. Editing would invalidate it.');
  const at = doc.getPage(r.index);
  if (a === 'Insert blank') doc.insertPage(r.index + 1, [at.getWidth(), at.getHeight()]);
  else if (a === 'Import page' || a === 'Replace page') {
    guard(doc);
    const source = await PDFDocument.load(await r.file!.arrayBuffer());
    guard(source);
    if (!Number.isInteger(r.amount) || r.amount < 1 || r.amount > source.getPageCount())
      reject('Choose an existing page in the imported file.');
    const [page] = await doc.copyPages(source, [r.amount - 1]);
    doc.insertPage(r.index + 1, page);
    if (a === 'Replace page') doc.removePage(r.index);
  } else if (a === 'Reverse pages' || a === 'Extract pages') doc = await arrange(doc, r);
  else if (a === 'Collage' || a === 'Combine pages') doc = await collage(doc, r);
  else if (a === 'Table of contents') toc(doc, r);
  else if (a === 'Delete range') {
    guard(doc);
    if (r.pages.length >= count) reject('Keep at least one page.');
    for (const i of [...r.pages].sort((a, b) => b - a)) doc.removePage(i);
  } else if (a === 'Split in half') {
    guard(doc);
    for (const i of [...r.pages].sort((a, b) => b - a)) {
      const orig = doc.getPage(i);
      if (orig.getRotation().angle % 360 || orig.node.Annots()?.size())
        reject('Split upright pages without annotations.');
      const [duplicate] = await doc.copyPages(doc, [i]);
      const { x, y, width: w, height: h } = orig.getCropBox();
      if (r.kind === 'Top and bottom') {
        orig.setCropBox(x, y + h / 2, w, h / 2);
        duplicate.setCropBox(x, y, w, h / 2);
      } else {
        orig.setCropBox(x, y, w / 2, h);
        duplicate.setCropBox(x + w / 2, y, w / 2, h);
      }
      doc.insertPage(i + 1, duplicate);
    }
  } else if (['Audio', 'Video', 'Attachment'].includes(a)) {
    const file = r.file!;
    if (a !== 'Attachment' && !file.type.startsWith(a.toLowerCase() + '/'))
      reject('Choose a matching media file.');
    await doc.attach(await file.arrayBuffer(), file.name, {
      mimeType: file.type || 'application/octet-stream',
      description: r.text || file.name,
    });
  } else if (a === 'Edit field') {
    const f = doc
      .getForm()
      .getFields()
      .find((field) => field.getName() === r.text);
    if (!f)
      throw Error('PDF: Enter the full name of an existing field. Use Detect fields to see names.');
    if (r.kind === 'Required') f.enableRequired();
    else if (r.kind === 'Optional') f.disableRequired();
    else if (r.kind === 'Read only') f.enableReadOnly();
    else if (r.kind === 'Editable') f.disableReadOnly();
    else throw Error('Choose a field property.');
  } else if (a === 'Flatten fields') {
    if (!doc.getForm().getFields().length) reject('This PDF has no form fields.');
    doc.getForm().flatten();
  } else if (box.includes(a) || a === 'Add bookmark') insertObject(doc, at, r);
  else if (a === 'Sign with certificate') {
    const { sign } = await import('./certificate');
    return sign(doc, r);
  } else {
    let changed = false;
    for (const i of r.pages) {
      const page = doc.getPage(i);
      if (a.startsWith('Rotate')) {
        const angle = a === 'Rotate left' || r.kind === 'Left' ? 270 : r.kind === '180°' ? 180 : 90;
        page.setRotation(degrees((page.getRotation().angle + angle) % 360));
      } else if (a === 'Page size') resize(page, r.kind);
      else if (a === 'Crop pages') {
        const { x, y, width, height } = page.getCropBox(),
          n = r.amount;
        if (!Number.isFinite(n) || n <= 0 || 2 * n >= Math.min(width, height))
          reject('Choose a smaller positive margin.');
        page.setCropBox(x + n, y + n, width - 2 * n, height - 2 * n);
      } else if (decorate(doc, page, r, i)) changed = true;
    }
    if (a === 'Delete watermark' && !changed)
      reject('No removable OpenDesk watermark was found on those pages.');
  }
  const bytes = await doc.save({ updateFieldAppearances: a === 'Create field' });
  const check = await PDFDocument.load(bytes);
  if (!check.getPageCount() || check.getPageCount() !== doc.getPageCount())
    reject('Could not verify the output.');
  return bytes.slice().buffer;
}
