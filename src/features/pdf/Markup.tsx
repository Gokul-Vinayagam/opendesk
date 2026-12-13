import { clamp, type MarkKind, safeText } from './studioTypes';
import { ImageInput } from './Signature';
import type { Studio } from './useStudio';
const tools: [MarkKind, string][] = [
  ['highlight', 'Highlight'],
  ['underline', 'Underline'],
  ['strike', 'Strikethrough'],
  ['text', 'Text box'],
  ['note', 'Comment'],
  ['stamp', 'Stamp'],
  ['rectangle', 'Rectangle'],
  ['ellipse', 'Ellipse'],
  ['line', 'Line'],
  ['arrow', 'Arrow'],
];
export default function Markup({
  studio: s,
  page,
  redact,
}: {
  studio: Studio;
  page: number;
  redact: boolean;
}) {
  const m = s.selected;
  return (
    <>
      {redact ? (
        <>
          <p>
            Place an area over every sensitive occurrence. Review the edges. Only the sanitized copy
            erases pixels. All pages become images and lose selectable text, links, interactive
            fields and metadata. The original stays on this device.
          </p>
          <button onClick={() => s.add('redact', page)}>Mark area</button>
        </>
      ) : (
        <>
          <p>
            Overlays flatten on save. Text and images underneath remain accessible. Use Redact for
            permanent removal or replacement.
          </p>
          {tools.map(([kind, title]) => (
            <button key={kind} onClick={() => s.add(kind, page)}>
              {title}
            </button>
          ))}
          <button onClick={() => s.show('Draw')}>Freehand</button>
          <ImageInput
            label="Add image"
            onImage={(image) => s.add('image', page, { image, height: 0.2 })}
            report={s.report}
          />
        </>
      )}
      {m && redact === (m.kind === 'redact') && (
        <>
          <label>
            Selected mark
            <select value={m.id} onChange={(e) => s.select(e.target.value)}>
              {s.marks.map((item, i) => (
                <option key={item.id} value={item.id}>
                  {i + 1}. {item.kind}
                </option>
              ))}
            </select>
          </label>
          {(['text', 'stamp', 'note'].includes(m.kind) || redact) && (
            <>
              <label>
                {redact ? 'Replacement text (optional)' : 'Annotation text'}
                <input
                  value={m.text}
                  onChange={(e) => s.change(m.id, { text: e.target.value, image: undefined })}
                />
              </label>
              {!redact && !safeText(m.text) && (
                <p role="alert">This font supports Latin text only.</p>
              )}
              <label>
                Text size
                <input
                  type="range"
                  min=".012"
                  max=".09"
                  step=".002"
                  value={m.fontSize}
                  onChange={(e) => s.change(m.id, { fontSize: Number(e.target.value) })}
                />
              </label>
            </>
          )}
          {redact && (
            <>
              <ImageInput
                label="Replace area with image"
                onImage={(image) => s.change(m.id, { image, text: '' })}
                report={s.report}
              />
              <button onClick={() => s.change(m.id, { image: undefined, text: '' })}>
                Black out area
              </button>
            </>
          )}
          {m.kind !== 'image' && (
            <label>
              Ink color
              <input
                type="color"
                value={m.color}
                onChange={(e) => s.change(m.id, { color: e.target.value })}
              />
            </label>
          )}
          {(['x', 'y', 'width', 'height'] as const).map((k, i) => {
            const min = i < 2 ? 0 : 0.02,
              max = [1 - m.width, 1 - m.height, 1 - m.x, 1 - m.y][i];
            return (
              <label key={k}>
                {['Left', 'Top', 'Width', 'Height'][i]}
                <input
                  type="range"
                  min={min}
                  max={max}
                  step=".002"
                  value={m[k]}
                  onChange={(e) => s.change(m.id, { [k]: clamp(Number(e.target.value), min, max) })}
                />
              </label>
            );
          })}
          <button onClick={() => s.remove(m.id)}>Delete mark</button>
        </>
      )}
      {redact && s.sanitizing && (
        <button className="studio-primary" onClick={() => s.copy('sanitize')}>
          Save sanitized copy
        </button>
      )}
    </>
  );
}
