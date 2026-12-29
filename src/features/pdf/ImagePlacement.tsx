import { useState } from 'react';
import type { Studio } from './useStudio';
export default function ImagePlacement({
  s,
  page,
  ordinal,
}: {
  s: Studio;
  page: number;
  ordinal: number;
}) {
  const [scale, resize] = useState(100),
    [x, moveX] = useState(0),
    [y, moveY] = useState(0),
    [rotation, turn] = useState<0 | 90 | 180 | 270>(0);
  return (
    <details>
      <summary>Move, resize or rotate the original image</summary>
      <p>
        Adjust draw {ordinal} on page {page + 1}. Leave the object number blank for the first draw.
        Offsets follow the image axes as percentages of its frame. Large changes may be clipped. The
        original stays in your library.
      </p>
      <label>
        Scale (%)
        <input
          type="number"
          min="1"
          max="500"
          value={scale}
          onChange={(e) => resize(e.target.valueAsNumber)}
        />
      </label>
      <label>
        Move right (%)
        <input
          type="number"
          min="-200"
          max="200"
          value={x}
          onChange={(e) => moveX(e.target.valueAsNumber)}
        />
      </label>
      <label>
        Move up (%)
        <input
          type="number"
          min="-200"
          max="200"
          value={y}
          onChange={(e) => moveY(e.target.valueAsNumber)}
        />
      </label>
      <label>
        Counterclockwise rotation
        <select value={rotation} onChange={(e) => turn(Number(e.target.value) as typeof rotation)}>
          {[0, 90, 180, 270].map((v) => (
            <option key={v} value={v}>
              {v}°
            </option>
          ))}
        </select>
      </label>
      <button
        disabled={
          !Number.isInteger(ordinal) ||
          ordinal < 1 ||
          ![scale, x, y].every(Number.isFinite) ||
          scale < 1 ||
          scale > 500 ||
          Math.abs(x) > 200 ||
          Math.abs(y) > 200 ||
          !(scale !== 100 || x || y || rotation)
        }
        onClick={() =>
          s.copy('replace', undefined, { kind: 'transform', page, ordinal, x, y, rotation, scale })
        }
      >
        Save repositioned copy
      </button>
    </details>
  );
}
