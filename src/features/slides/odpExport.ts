import { pptxFrame } from './pptxFrame';
import { odpTiming } from './timingExport';
import { zipSync, strToU8, type Zippable } from 'fflate';
import { escapeXml } from '../converter/xml';
import { visibleSlide, checkExpandedDeck } from './master';
import { readDeck, type Deck, type Item } from './model';
export const odpMime = 'application/vnd.oasis.opendocument.presentation';
const namespaces =
  ['office', 'style', 'text', 'table', 'draw', 'presentation', 'svg', 'fo']
    .map(
      (name) =>
        `xmlns:${name}="urn:oasis:names:tc:opendocument:xmlns:${name === 'draw' ? 'drawing' : name === 'fo' ? 'xsl-fo-compatible' : name === 'svg' ? 'svg-compatible' : name}:1.0"`,
    )
    .join(' ') +
  ' xmlns:anim="urn:oasis:names:tc:opendocument:xmlns:animation:1.0" xmlns:smil="urn:oasis:names:tc:opendocument:xmlns:smil-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" office:version="1.3"';
const header = '<?xml version="1.0" encoding="UTF-8"?>';
function safe(value: string) {
  if (/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/u.test(value))
    throw new Error('Remove invalid XML control characters before exporting.');
  return escapeXml(value);
}
const size = (n: number) => Number((n / 96).toFixed(9)) + 'in';

const paragraphs = (value: string, style = '') =>
  value
    .split(/\r?\n/)
    .map(
      (line) =>
        `<text:p${style ? ' text:style-name="' + style + '"' : ''}>${safe(line)
          .replace(/ +/g, (s) => `<text:s text:c="${s.length}"/>`)
          .replaceAll('\t', '<text:tab/>')}</text:p>`,
    )
    .join('');
const entry = (path: string, type: string) =>
  `<manifest:file-entry manifest:full-path="${path}" manifest:media-type="${type}"/>`;
export function odpExport(input: Deck) {
  if ([...(input.master ?? []), ...input.slides.flatMap((s) => s.items)].some((a) => a.shape))
    throw Error(
      'Use PPTX or a native copy to preserve these shapes. ODP supports rectangles and ellipses.',
    );
  checkExpandedDeck(input);
  const d = readDeck(JSON.stringify(input));
  const page = pptxFrame(d);
  function geometry(o: Item) {
    const { x, y, w, h } = page.position(o);
    return `svg:x="${size(x * 96)}" svg:y="${size(y * 96)}" svg:width="${size(w * 96)}" svg:height="${size(h * 96)}"`;
  }
  const files: Zippable = { mimetype: [strToU8(odpMime), { level: 0 }] };
  const manifest = [
    entry('/', odpMime),
    entry('styles.xml', 'text/xml'),
    entry('content.xml', 'text/xml'),
  ];
  const styles: string[] = [];
  const images = new Map<string, string>();
  let count = 0;
  function object(o: Item) {
    const id = ++count;
    if (o.rotation || ['audio', 'video', 'chart'].includes(o.kind))
      throw new Error(
        'ODP cannot retain rotated objects, media or charts. Use PPTX or a native project.',
      );
    const frame = `<draw:frame draw:id="shape${id}" xml:id="shape${id}" draw:style-name="G${id}" ${geometry(o)}>`;
    const fill =
      o.kind === 'image' || o.transparent
        ? 'draw:fill="none"'
        : `draw:fill="solid" draw:fill-color="${o.fill}"`;
    styles.push(
      `<style:style style:name="G${id}" style:family="graphic"><style:graphic-properties ${fill} draw:stroke="none" fo:padding="0in" draw:auto-grow-height="false" draw:textarea-vertical-align="${o.vertical ?? 'top'}"/></style:style>`,
    );
    if (o.kind === 'image') {
      if (o.flipH || o.flipV)
        throw Error('Use PPTX or reset flipped pictures before exporting ODP.');
      if (o.crop) throw Error('Use PPTX or reset picture crops before exporting ODP.');
      let path = images.get(o.src);
      if (!path) {
        const mime = o.src.slice(5, o.src.indexOf(';'));
        if (!['image/png', 'image/jpeg'].includes(mime))
          throw new Error('ODP supports PNG and JPEG images. Use a native project for WebP.');
        const bytes = atob(o.src.split(',')[1]);
        const image = new Uint8Array(bytes.length);
        for (let i = 0; i < bytes.length; i++) image[i] = bytes.charCodeAt(i);
        path = 'Pictures/image' + id + (mime === 'image/png' ? '.png' : '.jpg');
        files[path] = [image, { level: 0 }];
        manifest.push(entry(path, mime));
        images.set(o.src, path);
      }
      return (
        frame +
        `<draw:image xlink:href="${path}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/><svg:desc>${safe(o.text)}</svg:desc></draw:frame>`
      );
    }
    const pid = 'P' + id;
    styles.push(
      `<style:style style:name="${pid}" style:family="paragraph"><style:paragraph-properties fo:text-align="${o.align}"/><style:text-properties fo:font-size="${o.fontSize * 0.75 * page.ratio}pt" fo:font-style="${o.italic ? 'italic' : 'normal'}" fo:font-weight="${o.bold ? 'bold' : 'normal'}" fo:color="${o.color}"/></style:style>`,
    );
    if (o.kind === 'table') {
      const rows = o.rows!;
      styles.push(
        `<style:style style:name="C${id}" style:family="table-column"><style:table-column-properties style:column-width="${size((o.width * page.ratio) / rows[0].length)}"/></style:style>`,
      );
      const body = rows
        .map(
          (row) =>
            '<table:table-row>' +
            row
              .map(
                (cell) =>
                  '<table:table-cell office:value-type="string">' +
                  paragraphs(cell, pid) +
                  '</table:table-cell>',
              )
              .join('') +
            '</table:table-row>',
        )
        .join('');
      return (
        frame +
        `<table:table table:name="Data${id}">${('<table:table-column table:style-name="C' + id + '"/>').repeat(rows[0].length)}${body}</table:table></draw:frame>`
      );
    }
    const body = paragraphs(o.text, pid);
    if (o.kind === 'text')
      return frame + '<draw:text-box>' + body + '</draw:text-box></draw:frame>';
    return `<draw:${o.kind} draw:id="shape${id}" xml:id="shape${id}" draw:style-name="G${id}" ${geometry(o)}>${body}</draw:${o.kind}>`;
  }
  let total = 0;
  const pages = d.slides.map((s, i) => {
    styles.push(
      `<style:style style:name="Page${i}" style:family="drawing-page"><style:drawing-page-properties draw:fill="solid" draw:fill-color="${s.background}" presentation:visibility="${s.hidden ? 'hidden' : 'visible'}"/></style:style>`,
    );
    const timing = odpTiming(visibleSlide(d, s), count + 1);
    const body = visibleSlide(d, s)
      .items.map((o) => {
        total += o.text.length + (o.rows?.reduce((sum, row) => sum + row.join('').length, 0) ?? 0);
        if (total > 4_000_000 || count > 20000)
          throw new Error('Too much repeated content for ODP. Use a native project.');
        return object(o);
      })
      .join('');
    const notes = s.notes
      ? `<presentation:notes><draw:frame presentation:class="notes" svg:x="1in" svg:y="4in" svg:width="6in" svg:height="5in"><draw:text-box>${paragraphs(s.notes)}</draw:text-box></draw:frame></presentation:notes>`
      : '';
    return `<draw:page draw:name="${safe(s.name)}" draw:style-name="Page${i}" draw:master-page-name="Default">${body}${timing}${notes}</draw:page>`;
  });
  files['content.xml'] = strToU8(
    header +
      `<office:document-content ${namespaces}><office:automatic-styles>${styles.join('')}</office:automatic-styles><office:body><office:presentation>${pages.join('')}</office:presentation></office:body></office:document-content>`,
  );
  if (files['content.xml'].length > 40_000_000)
    throw new Error(
      'The ODP content exceeds the 40 MB expansion limit. Split the presentation or save a native copy.',
    );
  files['styles.xml'] = strToU8(
    header +
      `<office:document-styles ${namespaces}><office:styles/><office:automatic-styles><style:page-layout style:name="Wide"><style:page-layout-properties fo:page-width="${size(page.width * 96)}" fo:page-height="${size(page.height * 96)}" style:print-orientation="${page.width >= page.height ? 'landscape' : 'portrait'}"/></style:page-layout></office:automatic-styles><office:master-styles><style:master-page style:name="Default" style:page-layout-name="Wide"/></office:master-styles></office:document-styles>`,
  );
  files['META-INF/manifest.xml'] = strToU8(
    header +
      `<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3">${manifest.join('')}</manifest:manifest>`,
  );
  return zipSync(files, { level: 3 }).buffer as ArrayBuffer;
}
