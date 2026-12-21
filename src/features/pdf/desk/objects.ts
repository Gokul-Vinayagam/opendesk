import {
  PDFDocument,
  PDFPage,
  PDFName as N,
  PDFDict,
  PDFHexString as Hex,
  PDFString,
  PDFArray,
  rgb,
  degrees,
} from 'pdf-lib';
import type { Request } from './types';
const key = N.of;
export const reject = (message: string): never => {
  throw new Error('PDF: ' + message);
};
export function field(doc: PDFDocument, page: PDFPage, r: Request, rect: number[]) {
  const [x, y, width, height] = rect;
  const form = doc.getForm();
  const name = r.text.trim();
  if (!name || form.getFieldMaybe(name)) return reject('Use a new field name.');
  const opts = {
    x,
    y,
    width,
    height,
    borderWidth: 1,
    borderColor: rgb(0.25, 0.33, 0.49),
    backgroundColor: rgb(1, 1, 1),
  };
  if (r.kind === 'Signature') {
    const widget = doc.context.register(
      doc.context.obj({
        Type: 'Annot',
        Subtype: 'Widget',
        FT: 'Sig',
        F: 4,
        T: Hex.fromText(name),
        P: page.ref,
        Rect: [x, y, x + width, y + height],
      }),
    );
    page.node.addAnnot(widget);
    doc.catalog.getOrCreateAcroForm().addField(widget);
  } else if (r.kind === 'Checkbox') form.createCheckBox(name).addToPage(page, opts);
  else if (r.kind === 'Dropdown' || r.kind === 'Radio') {
    const choices = [
      ...new Set(
        r.value
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
      ),
    ];
    if (choices.length < 2 || choices.length > 20)
      reject('Supply 2 to 20 different comma-separated options.');
    if (r.kind === 'Dropdown') {
      const f = form.createDropdown(name);
      f.setOptions(choices);
      f.addToPage(page, opts);
    } else {
      const f = form.createRadioGroup(name);
      const size = Math.min(16, height, width / choices.length / 2);
      choices.forEach((v, i) => {
        const left = x + (i * width) / choices.length;
        f.addOptionToPage(v, page, { ...opts, x: left, width: size, height: size });
        page.drawText(v, {
          x: left + size + 2,
          y: y + 2,
          size: Math.min(10, (width / choices.length - size - 4) / Math.max(1, v.length)),
        });
      });
    }
  } else form.createTextField(name).addToPage(page, opts);
}
export function bookmark(doc: PDFDocument, page: PDFPage, title: string) {
  const ctx = doc.context;
  let parent = doc.catalog.get(key('Outlines'));
  if (!parent) {
    parent = ctx.register(ctx.obj({ Type: 'Outlines', Count: 0 }));
    doc.catalog.set(key('Outlines'), parent);
  }
  const tree = ctx.lookup(parent, PDFDict);
  const last = tree.get(key('Last'));
  const obj = ctx.obj({
    Title: Hex.fromText(title),
    Parent: parent,
    Dest: [page.ref, 'Fit'],
    Prev: last,
  });
  const ref = ctx.register(obj);
  if (last) ctx.lookup(last, PDFDict).set(key('Next'), ref);
  else tree.set(key('First'), ref);
  tree.set(key('Last'), ref);
  const count = Number(tree.get(key('Count')) ?? 0);
  tree.set(key('Count'), ctx.obj(count < 0 ? count - 1 : count + 1));
}
export function insertObject(doc: PDFDocument, page: PDFPage, r: Request) {
  if (r.action === 'Add bookmark') return bookmark(doc, page, r.text);
  if (page.getRotation().angle % 360) reject('Use an upright page for positioned objects.');
  const box = page.getCropBox();
  if (
    ![r.x, r.y, r.w, r.h].every(Number.isFinite) ||
    r.x < 0 ||
    r.y < 0 ||
    r.w <= 0 ||
    r.h <= 0 ||
    r.x + r.w > 100 ||
    r.y + r.h > 100
  )
    reject('Keep the object inside the page.');
  const x = box.x + (r.x * box.width) / 100,
    y = box.y + ((100 - r.h - r.y) * box.height) / 100,
    w = (box.width * r.w) / 100,
    h = (box.height * r.h) / 100;
  if (r.action === 'Create field') return field(doc, page, r, [x, y, w, h]);
  if (r.action === 'Link') {
    const url = new URL(r.text);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password)
      reject('Use an HTTP or HTTPS link without credentials.');
    const link = doc.context.obj({
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [x, y, x + w, y + h],
      Border: [0, 0, 1],
      C: [0.12, 0.4, 0.9],
      A: {
        Type: 'Action',
        S: 'URI',
        URI: PDFString.of(url.href.replaceAll('(', '%28').replaceAll(')', '%29')),
      },
    });
    page.node.addAnnot(doc.context.register(link));
    return;
  }
  const rows = r.text
    .trim()
    .split(/\r?\n/)
    .map((row) => row.split(/\t|,/));
  const cols = Math.max(...rows.map((row) => row.length));
  const cw = w / cols,
    ch = h / rows.length;
  if (cols > 25 || rows.length > 100 || ch < 10 || cw < 14)
    reject('Use fewer rows or columns, or enlarge the table.');
  rows.forEach((row, i) => {
    for (let j = 0; j < cols; j++) {
      const text = row[j] || '';
      const left = x + cw * j,
        base = y + h - (i + 1) * ch;
      const size = Math.min(12, ch * 0.65, (cw - 6) / Math.max(1, text.length));
      if (size < 5) reject('A cell is too long to display. Enlarge the table or shorten the text.');
      page.drawRectangle({
        x: left,
        y: base,
        width: cw,
        height: ch,
        borderColor: rgb(0.5, 0.56, 0.61),
        borderWidth: 0.6,
        color: i ? rgb(1, 1, 1) : rgb(0.85, 0.9, 0.95),
      });
      page.drawText(text, { x: left + 3, y: base + (ch - size) / 2 + 1, size });
    }
  });
}
export function decorate(doc: PDFDocument, page: PDFPage, r: Request, index: number) {
  const { x, y, width: w, height: h } = page.getCropBox();
  const color = rgb(
    parseInt(r.color.slice(1, 3), 16) / 255,
    parseInt(r.color.slice(3, 5), 16) / 255,
    parseInt(r.color.slice(5), 16) / 255,
  );
  const name = key('OpenDeskWatermark');
  if (r.action === 'Delete watermark') {
    const streams = page.node.normalizedEntries().Contents;
    let removed = false;
    if (streams instanceof PDFArray)
      for (let i = streams.size() - 1; i >= 0; i--) {
        const stream = doc.context.lookup(streams.get(i));
        if (stream && 'dict' in stream && stream.dict instanceof PDFDict && stream.dict.has(name)) {
          streams.remove(i);
          removed = true;
        }
      }
    return removed;
  }
  if (r.action === 'Watermark') {
    // pdf-lib creates a new page content stream on the first drawing operation.
    const size = Math.min(54, ((w * 0.65) / Math.max(1, r.text.length)) * 1.65);
    page.drawText(r.text, {
      x: x + w * 0.19,
      y: y + h * 0.34,
      size,
      rotate: degrees(30),
      color,
      opacity: 0.23,
    });
    const streams = page.node.normalizedEntries().Contents!;
    const stream = doc.context.lookup(streams.get(streams.size() - 1));
    if (!stream || !('dict' in stream) || !(stream.dict instanceof PDFDict))
      return reject('Cannot isolate this watermark stream.');
    stream.dict.set(name, doc.context.obj(true));
  } else if (r.action === 'Background') {
    page.drawRectangle({
      x,
      y,
      width: w,
      height: h,
      color,
      blendMode: 'Multiply' as import('pdf-lib').BlendMode,
    });
  } else {
    const replace = (text: string) =>
      text
        .replaceAll('{page}', String(index + 1))
        .replaceAll('{pages}', String(doc.getPageCount()));
    if (r.action === 'Header and footer') {
      if (!r.text && !r.value) reject('Enter a header or footer.');
      if (r.text) page.drawText(replace(r.text), { x: x + 22, y: y + h - 24, size: 11, color });
      if (r.value) page.drawText(replace(r.value), { x: x + 22, y: y + 16, size: 11, color });
    } else {
      const number = r.pages.indexOf(index) + r.amount;
      const label =
        r.action === 'Bates numbering' ? r.text + String(number).padStart(6, '0') : String(number);
      page.drawText(label, { x: x + w / 2 - label.length * 3, y: y + 16, size: 11, color });
    }
  }
  return true;
}
