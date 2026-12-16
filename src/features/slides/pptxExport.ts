import { visibleSlide } from './master';
import PptxGenJS from 'pptxgenjs';
import { readDeck, type Deck } from './model';
export async function pptxExport(input: Deck) {
  const d = readDeck(JSON.stringify(input)),
    p = new PptxGenJS();
  p.defineLayout({ name: 'OPENDESK', width: 13.333333, height: 7.5 });
  p.layout = 'OPENDESK';
  p.author = 'OpenDesk';
  p.title = d.name;
  for (const s of d.slides) {
    const out = p.addSlide();
    out.background = { color: s.background.slice(1) };
    out.addNotes(s.notes);
    for (const o of visibleSlide(d, s).items) {
      const box = {
        x: o.x / 96,
        y: o.y / 96,
        w: o.width / 96,
        h: o.height / 96,
        rotate: o.rotation,
      };
      if (o.kind === 'image') out.addImage({ ...box, data: o.src, altText: o.text });
      else if (o.kind === 'text')
        out.addText(o.text, {
          ...box,
          fontSize: o.fontSize * 0.75,
          color: o.color.slice(1),
          fill: { color: o.fill.slice(1) },
          bold: o.bold,
          align: o.align,
          margin: 0,
          breakLine: false,
          fontFace: 'Arial',
          valign: 'top',
        });
      else
        out.addShape(o.kind === 'ellipse' ? p.ShapeType.ellipse : p.ShapeType.rect, {
          ...box,
          fill: { color: o.fill.slice(1) },
          line: { color: o.fill.slice(1) },
        });
    }
  }
  const output = await p.write({ outputType: 'arraybuffer' });
  if (!(output instanceof ArrayBuffer)) throw new Error('PPTX export failed.');
  return output;
}
