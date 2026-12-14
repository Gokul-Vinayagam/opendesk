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
export function odpSlides(entries: Record<string, Uint8Array>): Slide[] {
  if (!entries['content.xml']) throw new Error('ODP content.xml is missing.');
  const doc = xmlDocument(strFromU8(entries['content.xml']));
  let width = 960,
    height = 720;
  const styles = entries['styles.xml'] ? xmlDocument(strFromU8(entries['styles.xml'])) : doc;
  const props = descendants(styles, 'page-layout-properties')[0];
  if (props) {
    width = length(attribute(props, 'page-width')) || width;
    height = length(attribute(props, 'page-height')) || height;
  }
  const pages = descendants(doc, 'page');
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
    for (const el of Array.from(page.children)) {
      if (['notes', 'animations'].includes(el.localName)) continue;
      if (!['frame', 'rect', 'ellipse'].includes(el.localName)) {
        slide.unsupported.push(el.localName);
        continue;
      }
      if (attribute(el, 'transform')) {
        slide.unsupported.push('transformed object');
        continue;
      }
      const item: SlideItem = {
        kind: el.localName === 'ellipse' ? 'ellipse' : 'rect',
        x: length(attribute(el, 'x')),
        y: length(attribute(el, 'y')),
        width: length(attribute(el, 'width')),
        height: length(attribute(el, 'height')),
        fill: 'transparent',
      };
      const image = descendants(el, 'image')[0];
      if (image) {
        try {
          item.kind = 'image';
          item.src = imageData(entries, attribute(image, 'href').replace(/^.\//, ''));
        } catch {
          slide.unsupported.push('unsupported or external image');
          continue;
        }
      } else if (descendants(el, 'text-box').length) {
        item.kind = 'text';
        item.text = descendants(el, 'p')
          .map((p) => p.textContent ?? '')
          .join('\n');
        item.fontSize = 24;
        item.color = '#202824';
      } else if (el.localName === 'frame') {
        slide.unsupported.push('unsupported frame');
        continue;
      }
      slide.items.push(item);
    }
    return slide;
  });
}
