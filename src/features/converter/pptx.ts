import { pptxEntrances } from './entrances';
import { readShow } from '../slides/pptxShow';
import { embeddedMedia } from './pptxMedia';
import { editableFrame } from './pptxData';
import { strFromU8 } from 'fflate';
import { xmlDocument, descendants, attribute } from './xml';
import { type Slide, type SlideItem, imageData, relativePath } from './slideModel';
export function pptxSlides(entries: Record<string, Uint8Array>, editable = false): Slide[] {
  const read = (path: string) => {
    if (!entries[path]) throw new Error('PPTX is missing ' + path);
    return xmlDocument(strFromU8(entries[path]));
  };
  const rels = (path: string) => {
    const bits = path.split('/'),
      name = bits.pop();
    const relpath = bits.join('/') + '/_rels/' + name + '.rels';
    const map = new Map<string, { path: string; type: string }>();
    if (entries[relpath])
      for (const r of descendants(read(relpath), 'Relationship')) {
        if (attribute(r, 'TargetMode') === 'External') continue;
        map.set(attribute(r, 'Id'), {
          path: relativePath(path, attribute(r, 'Target')),
          type: attribute(r, 'Type'),
        });
      }
    return map;
  };
  const pres = read('ppt/presentation.xml'),
    size = descendants(pres, 'sldSz')[0],
    width = Number(size?.getAttribute('cx') || 9144000) / 9525,
    height = Number(size?.getAttribute('cy') || 6858000) / 9525;
  const links = rels('ppt/presentation.xml');
  const ids = descendants(pres, 'sldId');
  if (ids.length > 100) throw new Error('Presentation conversion is limited to 100 slides.');
  let available = 30_000_000;
  const reserve = (size: number) => {
    available -= 4 * Math.ceil(size / 3) + 32;
    if (available < 0) throw new Error('embedded content exceeds the 30 MB project limit');
  };
  return ids.map((id, index) => {
    const rid = id.getAttribute('r:id') ?? '',
      path = links.get(rid)?.path;
    if (!path) throw new Error('PPTX slide relationships are incomplete.');
    const doc = read(path),
      relationships = rels(path),
      layoutPath = Array.from(relationships.values()).find((r) =>
        r.type.endsWith('/slideLayout'),
      )?.path;
    const layout = layoutPath ? read(layoutPath) : undefined;
    const slide: Slide = {
      name: 'Slide ' + (index + 1),
      width,
      height,
      items: [],
      text: descendants(doc, 'p')
        .map((p) =>
          descendants(p, 't')
            .map((t) => t.textContent ?? '')
            .join(''),
        )
        .join('\n'),
      unsupported: [],
      background: '#ffffff',
      notes: '',
    };
    if (editable) {
      Object.assign(slide, readShow(doc));
      const bg = descendants(doc, 'bg')[0];
      const color = bg && descendants(bg, 'srgbClr')[0];
      if (color) slide.background = '#' + attribute(color, 'val');
      const notesPath = [...relationships.values()].find((r) =>
        r.type.endsWith('/notesSlide'),
      )?.path;
      if (notesPath)
        slide.notes = descendants(read(notesPath), 'sp')
          .filter((s) => attribute(descendants(s, 'ph')[0] ?? s, 'type') === 'body')
          .flatMap((s) =>
            descendants(s, 'p').map((p) =>
              descendants(p, 't')
                .map((t) => t.textContent ?? '')
                .join(''),
            ),
          )
          .join('\n');
    }
    const tree = descendants(doc, 'spTree')[0];
    if (!tree) throw new Error('PPTX slide content is missing.');
    const targets = new Map<string, SlideItem>();
    for (const element of Array.from(tree.children)) {
      const nv = editable && descendants(element, 'cNvPr')[0];
      const id = nv && attribute(nv, 'id');
      if (['nvGrpSpPr', 'grpSpPr', 'extLst'].includes(element.localName)) continue;
      if (editable && element.localName === 'graphicFrame') {
        try {
          const frame = editableFrame(element, relationships, read);
          slide.items.push(frame);
          if (id) targets.set(id, frame);
        } catch (e) {
          slide.unsupported.push(e instanceof Error ? e.message : 'unsupported graphic frame');
        }
        continue;
      }
      const media = ['videoFile', 'audioFile', 'media'].some(
        (tag) => descendants(element, tag).length,
      );
      if (media && !editable) {
        slide.unsupported.push(
          'embedded media (open the native OpenDesk project to retain playback)',
        );
        continue;
      }
      if (!['sp', 'pic'].includes(element.localName)) {
        slide.unsupported.push(element.localName);
        continue;
      }
      let transform: Element | undefined = descendants(element, 'xfrm')[0];
      if (!transform && layout) {
        const ph = descendants(element, 'ph')[0];
        if (ph) {
          const match = descendants(layout, 'sp').find((s) => {
            const candidate = descendants(s, 'ph')[0];
            return (
              candidate &&
              attribute(candidate, 'idx') === attribute(ph, 'idx') &&
              attribute(candidate, 'type') === attribute(ph, 'type')
            );
          });
          transform = match ? descendants(match, 'xfrm')[0] : undefined;
        }
      }
      const off = transform ? descendants(transform, 'off')[0] : undefined,
        ext = transform ? descendants(transform, 'ext')[0] : undefined;
      if (!transform || !off || !ext) {
        slide.unsupported.push('unresolved placeholder position');
        continue;
      }
      if (
        (!editable && Number(attribute(transform, 'rot'))) ||
        attribute(transform, 'flipH') === '1' ||
        attribute(transform, 'flipV') === '1'
      ) {
        slide.unsupported.push('rotated/flipped object');
        continue;
      }
      const item: SlideItem = {
        kind: 'rect',
        x: Number(attribute(off, 'x')) / 9525,
        y: Number(attribute(off, 'y')) / 9525,
        width: Number(attribute(ext, 'cx')) / 9525,
        height: Number(attribute(ext, 'cy')) / 9525,
        rotation: Number(attribute(transform, 'rot')) / 60000,
      };
      if (media) {
        try {
          Object.assign(item, embeddedMedia(element, relationships, entries, reserve));
        } catch (e) {
          slide.unsupported.push(e instanceof Error ? e.message : 'unsupported media');
          continue;
        }
      } else if (element.localName === 'pic') {
        const blip = descendants(element, 'blip')[0],
          rel = blip ? relationships.get(attribute(blip, 'embed')) : undefined;
        if (!rel) {
          slide.unsupported.push('external image');
          continue;
        }
        if (
          descendants(element, 'srcRect').some((el) =>
            Array.from(el.attributes).some((a) => Number(a.value) !== 0),
          )
        ) {
          slide.unsupported.push('cropped image');
          continue;
        }
        try {
          item.kind = 'image';
          const props = descendants(element, 'cNvPr')[0];
          if (editable && props) item.text = attribute(props, 'descr') || attribute(props, 'name');
          if (editable) reserve(entries[rel.path]?.length ?? 0);
          item.src = imageData(entries, rel.path);
        } catch {
          slide.unsupported.push('unsupported image encoding');
          continue;
        }
      } else {
        const texts = descendants(element, 'p');
        const shape = descendants(element, 'prstGeom')[0]?.getAttribute('prst') ?? 'rect';
        if (!['rect', 'roundRect', 'ellipse'].includes(shape)) {
          slide.unsupported.push('custom shape ' + shape);
          continue;
        }
        const fill = descendants(element, 'spPr')[0];
        const rgb = fill ? descendants(fill, 'srgbClr')[0] : undefined;
        item.fill = rgb ? '#' + attribute(rgb, 'val') : 'transparent';
        item.kind = shape === 'ellipse' ? 'ellipse' : 'rect';
        if (texts.some((p) => descendants(p, 't').some((t) => t.textContent))) {
          if (!editable || shape !== 'ellipse') item.kind = 'text';
          item.text = texts
            .map((p) =>
              descendants(p, 't')
                .map((t) => t.textContent ?? '')
                .join(''),
            )
            .join('\n');
          const rp = descendants(element, 'rPr')[0];
          item.fontSize = Math.max(
            8,
            Math.min(144, ((Number(rp ? attribute(rp, 'sz') : 1800) / 100) * 96) / 72 || 24),
          );
          item.color = '#202824';
          if (editable) {
            const color = rp && descendants(rp, 'srgbClr')[0];
            if (color) item.color = '#' + attribute(color, 'val');
            item.bold = !!rp && attribute(rp, 'b') === '1';
            const alignment = descendants(element, 'pPr')[0]?.getAttribute('algn');
            item.align = alignment === 'ctr' ? 'center' : alignment === 'r' ? 'right' : 'left';
          }
        }
      }
      slide.items.push(item);
      if (id) targets.set(id, item);
    }
    if (editable) pptxEntrances(doc, targets);
    return slide;
  });
}
