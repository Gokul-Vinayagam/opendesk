import type { CSSProperties } from 'react';
import type { Deck, Slide } from './model';
import { pptxFrame } from './pptxFrame';

// Ink and stage share an inner 16:9 coordinate system. The viewport outside
// it follows the selected paper proportions, even as the device rotates.
export function presenterFrame(deck: Deck, slide: Slide) {
  let frame = pptxFrame(deck);
  let fallback = false;
  if (deck.restoreFrame) {
    try {
      slide.items.forEach(frame.position);
    } catch {
      frame = pptxFrame({ ...deck, restoreFrame: false });
      fallback = true;
    }
  }
  const { width, height, ratio, left, top } = frame;
  const outer: CSSProperties = {
    width: 'min(100%, ' + (84 * width) / height + 'vh)',
    aspectRatio: width + ' / ' + height,
    overflow: 'hidden',
    background: slide.background,
  };
  const inner: CSSProperties = {
    position: 'absolute',
    width: (1280 * ratio * 100) / (width * 96) + '%',
    height: (720 * ratio * 100) / (height * 96) + '%',
    left: (left * 100) / (width * 96) + '%',
    top: (top * 100) / (height * 96) + '%',
  };
  return { outer, inner, fallback };
}
