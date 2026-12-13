import {
  concatTransformationMatrix,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  StandardFonts,
  type PDFDocument,
} from 'pdf-lib';
import { safeText, type Mark } from './studioTypes';
export async function paintMarks(doc: PDFDocument, marks: Mark[]) {
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const mark of marks) {
    if (mark.kind === 'redact') throw new Error('Redaction requires sanitized image export.');
    if (!safeText(mark.text))
      throw new Error('Use Latin text for PDF overlays. Unsupported characters were not exported.');
    const page = doc.getPage(mark.page);
    const { width: w, height: h, x: cx, y: cy } = page.getCropBox();
    const rotation = ((page.getRotation().angle % 360) + 360) % 360;
    const width = rotation % 180 ? h : w,
      height = rotation % 180 ? w : h;
    const matrix: [number, number, number, number, number, number] =
      rotation === 90
        ? [0, 1, -1, 0, w, 0]
        : rotation === 180
          ? [-1, 0, 0, -1, w, h]
          : rotation === 270
            ? [0, -1, 1, 0, 0, h]
            : [1, 0, 0, 1, 0, 0];
    page.pushOperators(
      pushGraphicsState(),
      concatTransformationMatrix(1, 0, 0, 1, cx, cy),
      concatTransformationMatrix(...matrix),
    );
    const x = mark.x * width,
      y = (1 - mark.y - mark.height) * height;
    const mw = mark.width * width,
      mh = mark.height * height;
    const hex = mark.color.replace('#', '');
    const color = rgb(
      parseInt(hex.slice(0, 2), 16) / 255,
      parseInt(hex.slice(2, 4), 16) / 255,
      parseInt(hex.slice(4, 6), 16) / 255,
    );
    const line = (x1: number, y1: number, x2: number, y2: number) =>
      page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, color, thickness: 2 });
    if (mark.kind === 'image' && mark.image) {
      const image = mark.image.startsWith('data:image/png')
        ? await doc.embedPng(mark.image)
        : await doc.embedJpg(mark.image);
      page.drawImage(image, { x, y, width: mw, height: mh });
    } else if (['text', 'note', 'stamp'].includes(mark.kind)) {
      if (mark.kind === 'note')
        page.drawRectangle({ x, y, width: mw, height: mh, color: rgb(1, 0.97, 0.7) });
      if (mark.kind === 'stamp')
        page.drawRectangle({ x, y, width: mw, height: mh, borderColor: color, borderWidth: 2 });
      page.drawText(mark.text, {
        x: x + 3,
        y: y + mh - mark.fontSize * width - 3,
        size: mark.fontSize * width,
        font,
        color,
        lineHeight: mark.fontSize * width * 1.2,
      });
    } else if (mark.kind === 'highlight')
      page.drawRectangle({ x, y, width: mw, height: mh, color, opacity: 0.3 });
    else if (mark.kind === 'rectangle')
      page.drawRectangle({ x, y, width: mw, height: mh, borderColor: color, borderWidth: 2 });
    else if (mark.kind === 'ellipse')
      page.drawEllipse({
        x: x + mw / 2,
        y: y + mh / 2,
        xScale: mw / 2,
        yScale: mh / 2,
        borderColor: color,
        borderWidth: 2,
      });
    else if (mark.kind === 'underline' || mark.kind === 'strike') {
      const sy = y + (mark.kind === 'strike' ? mh / 2 : 0);
      line(x, sy, x + mw, sy);
    } else if (mark.kind === 'line' || mark.kind === 'arrow') {
      line(x, y + mh, x + mw, y);
      if (mark.kind === 'arrow') {
        const angle = Math.atan2(-mh, mw),
          size = Math.min(12, mw / 3);
        for (const side of [-1, 1])
          line(
            x + mw,
            y,
            x + mw - size * Math.cos(angle + side * 0.5),
            y - size * Math.sin(angle + side * 0.5),
          );
      }
    } else if (mark.kind === 'ink' && mark.points) {
      for (let i = 1; i < mark.points.length; i++) {
        const a = mark.points[i - 1],
          b = mark.points[i];
        line(x + a.x * mw, y + mh - a.y * mh, x + b.x * mw, y + mh - b.y * mh);
      }
    }
    page.pushOperators(popGraphicsState());
  }
}
