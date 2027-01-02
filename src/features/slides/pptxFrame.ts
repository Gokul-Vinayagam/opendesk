import type { DeckExtras } from './desk/extras';
// The editor always uses 1280 × 720 coordinates. A non-wide original is
// centered inside that stage. Invert the import transform for all still exports.
export function pptxFrame(d: DeckExtras) {
  const width = d.widthInches ?? 1280 / 96,
    height = d.heightInches ?? (width * 9) / 16;
  const ratio = (d.restoreFrame ? Math.max : Math.min)((width * 96) / 1280, (height * 96) / 720);
  const left = (width * 96 - 1280 * ratio) / 2,
    top = (height * 96 - 720 * ratio) / 2;
  function position(o: { x: number; y: number; width: number; height: number }) {
    const x = (o.x * ratio + left) / 96,
      y = (o.y * ratio + top) / 96,
      w = (o.width * ratio) / 96,
      h = (o.height * ratio) / 96;
    if (x < -0.0002 || y < -0.0002 || x + w > width + 0.0002 || y + h > height + 0.0002)
      throw Error(
        'An object is outside the original slide. In Slide size, turn off Restore original frame to fit the entire canvas.',
      );
    return { x: Math.max(x, 0), y: Math.max(y, 0), w, h };
  }
  return { width, height, ratio, left, top, position };
}

// PNG output already includes the selected margins. Fit it once, edge to edge,
// when creating a single-picture PowerPoint slide.
export function pictureFrame(d: DeckExtras) {
  const { width, height } = pptxFrame(d);
  const w = Math.min(1280, (720 * width) / height),
    h = Math.min(720, (1280 * height) / width);
  return {
    size: { widthInches: width, heightInches: height, restoreFrame: true },
    box: { x: (1280 - w) / 2, y: (720 - h) / 2, width: w, height: h },
  };
}
