import { odpEntrances } from './entrances';
import { odpStyles, odpParagraphs, odpRows } from './odpStyle';
import { strFromU8 } from 'fflate';
import { xmlDocument, descendants, attribute } from './xml';
import { type Slide, type SlideItem, imageData } from './slideModel';
const length = (value: string) => {
  const n = parseFloat(value) || 0;
  return value.endsWith('cm')
    ? (n * 96) / 2.54
    : value.endsWith('mm')
      ? (n * 96) / 25.4
      : value.endsWith('in')
        ? n * 96
        : value.endsWith('pt')
          ? (n * 96) / 72
          : n;
};
export function odpSlides(entries: Record<string, Uint8Array>, editable = false): Slide[] {
  if (!entries['content.xml']) throw new Error('ODP content.xml is missing.');
  const doc = xmlDocument(strFromU8(entries['content.xml']));
  let width = 960,
    height = 720;
  const styles = entries['styles.xml'] ? xmlDocument(strFromU8(entries['styles.xml'])) : doc;
  const master = descendants(styles, 'master-page')[0];
  const layout =
    master &&
    descendants(styles, 'page-layout').find(
      (l) => attribute(l, 'name') === attribute(master, 'page-layout-name'),
    );
  const props = descendants(layout ?? styles, 'page-layout-properties')[0];
  if (props) {
    width = length(attribute(props, 'page-width')) || width;
    height = length(attribute(props, 'page-height')) || height;
  }
  const presentation = descendants(doc, 'presentation')[0];
  if (
    editable &&
    doc.documentElement.lookupNamespaceURI('draw') &&
    doc.documentElement.lookupNamespaceURI('draw') !==
      'urn:oasis:names:tc:opendocument:xmlns:drawing:1.0'
  )
    throw new Error('Invalid OpenDocument drawing namespace.');
  if (editable && !presentation) throw new Error('This is not an OpenDocument presentation.');
  const pages = descendants(presentation ?? doc, 'page');
  const style = odpStyles(styles, doc);
  let remaining = 30_000_000;
  if (editable && descendants(doc, 's').length > 100000) throw new Error('Too many ODP text runs.');
  let space = 0;
  for (const node of descendants(doc, 's')) {
    space += Number(attribute(node, 'c') || 1);
    if (!Number.isSafeInteger(space) || space > 3000000)
      throw new Error('ODP space expansion is too large.');
  }

  if (pages.length > 100) throw new Error('Presentation conversion is limited to 100 slides.');
  return pages.map((page, index) => {
    const slide: Slide = {
      name: attribute(page, 'name') || 'Slide ' + (index + 1),
      width,
      height,
      text: descendants(page, 'p')
        .map((p) => p.textContent ?? '')
        .join('\n'),
      items: [],
      unsupported: [],
    };
    if (editable) {
      slide.background = style.background(page);
      slide.hidden = style.hidden(page);
      const notes = descendants(page, 'notes')[0];
      if (notes)
        slide.notes = descendants(notes, 'frame')
          .filter((f) => ['', 'notes'].includes(attribute(f, 'class')))
          .map(odpParagraphs)
          .join('\n');
    }
    const targets = new Map<string, SlideItem>();
    for (const el of Array.from(page.children)) {
      if (
        ['notes', 'animations'].includes(el.localName) ||
        ['par', 'seq', 'title', 'desc'].includes(el.localName)
      )
        continue;
      let kind = el.localName;
      if (editable && kind === 'custom-shape') {
        const geometry = descendants(el, 'enhanced-geometry')[0];
        const type = geometry && attribute(geometry, 'type');
        if (
          geometry &&
          ['mirror-horizontal', 'mirror-vertical'].some((k) =>
            ['true', '1'].includes(attribute(geometry, k)),
          )
        )
          throw new Error('Mirrored ODP shapes are unsupported.');
        if (type && ['ooxml-rect', 'rectangle', 'rect'].includes(type)) kind = 'rect';
        if (type && ['ooxml-ellipse', 'ellipse', 'circle'].includes(type)) kind = 'ellipse';
      }
      if (!['frame', 'rect', 'ellipse'].includes(kind)) {
        slide.unsupported.push(el.localName);
        continue;
      }
      if (attribute(el, 'transform')) {
        slide.unsupported.push('transformed object');
        continue;
      }
      const item: SlideItem = {
        kind: kind === 'ellipse' ? 'ellipse' : 'rect',
        x: length(attribute(el, 'x')),
        y: length(attribute(el, 'y')),
        width: length(attribute(el, 'width')),
        height: length(attribute(el, 'height')),
        fill: 'transparent',
      };
      const image = descendants(el, 'image')[0];
      const table = descendants(el, 'table')[0];
      if (editable) {
        Object.assign(item, style.textProps(el));
        item.fill = style.fill(el) ?? 'transparent';
        if (
          descendants(el, 'object').length ||
          descendants(el, 'object-ole').length ||
          descendants(el, 'plugin').length
        )
          throw new Error('Embedded OpenDocument objects and media are unsupported.');
      }
      if (table && editable) {
        item.kind = 'table';
        item.rows = odpRows(table);
      } else if (image) {
        try {
          item.kind = 'image';
          const path = attribute(image, 'href').replace(/^\.\//, '');
          if (!path || /^[a-z]+:|^\/|\.\.|[\\?#]/i.test(path)) throw new Error('external image');
          const bytes = entries[path]?.length ?? 0;
          remaining -= 4 * Math.ceil(bytes / 3) + 32;
          if (remaining < 0 || bytes > 5000000) throw new Error('oversized image');
          item.src = imageData(entries, path);
          if (editable) item.text = descendants(el, 'desc')[0]?.textContent ?? '';
        } catch {
          slide.unsupported.push('unsupported, oversized or external image');
          continue;
        }
      } else if (descendants(el, 'text-box').length) {
        item.kind = 'text';
        item.text = descendants(el, 'p')
          .map((p) => p.textContent ?? '')
          .join('\n');
        if (editable) item.text = odpParagraphs(el);
        else {
          item.fontSize = 24;
          item.color = '#202824';
        }
      } else if (el.localName === 'frame') {
        slide.unsupported.push('unsupported frame');
        continue;
      }
      if (editable && ['ellipse', 'rect'].includes(kind)) {
        item.text = odpParagraphs(el);
        if (item.text && kind === 'rect') item.kind = 'text';
      }
      if (editable && (!attribute(el, 'width') || !attribute(el, 'height')))
        throw new Error('ODP frame dimensions are missing.');
      slide.items.push(item);
      if (editable && attribute(el, 'id')) targets.set(attribute(el, 'id'), item);
    }
    if (editable) odpEntrances(page, targets);
    return slide;
  });
}
