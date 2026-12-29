import CropPanel from './CropPanel';
import MediaAccessibility from './MediaAccessibility';
import { isMedia } from './media';
import AnimationProperties from './AnimationProperties';
import DataProperties from './DataProperties';
import type { Item } from './model';
export default function Properties({
  object,
  update,
  remove,
  layer,
}: {
  object: Item;
  update: (p: Partial<Item>) => void;
  remove: () => void;
  layer: (front: boolean) => void;
}) {
  return (
    <aside className="slide-properties" aria-label="Object properties">
      <h3>Selected {object.kind}</h3>
      <label>
        {object.kind === 'image' ? 'Image description' : 'Object text'}
        <textarea
          aria-label={object.kind === 'image' ? 'Image description' : 'Object text'}
          value={object.text}
          onChange={(e) => update({ text: e.target.value })}
        />
      </label>
      {object.kind === 'image' && (
        <>
          <label>
            <input
              type="checkbox"
              checked={!!object.flipH}
              onChange={(e) => update({ flipH: e.target.checked })}
            />
            Flip horizontally
          </label>
          <label>
            <input
              type="checkbox"
              checked={!!object.flipV}
              onChange={(e) => update({ flipV: e.target.checked })}
            />
            Flip vertically
          </label>
          <CropPanel object={object} update={update} />
        </>
      )}
      {(object.kind === 'table' || object.kind === 'chart') && (
        <DataProperties object={object} update={update} />
      )}
      <div className="slide-tools">
        {(['x', 'y', 'width', 'height', 'fontSize', 'rotation'] as const).map((k) => (
          <label key={k}>
            {k}
            <input
              type="number"
              aria-label={'Object ' + k}
              value={object[k]}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (!Number.isFinite(n)) return;
                const p = { ...object, [k]: n };
                if (
                  p.x < 0 ||
                  p.y < 0 ||
                  p.width < 10 ||
                  p.height < 10 ||
                  p.x + p.width > 1280 ||
                  p.y + p.height > 720 ||
                  p.fontSize < 8 ||
                  p.fontSize > 144 ||
                  Math.abs(p.rotation) > 360
                )
                  return;
                update({ [k]: n });
              }}
            />
          </label>
        ))}
      </div>
      <label>
        Text color
        <input
          type="color"
          value={object.color}
          onChange={(e) => update({ color: e.target.value })}
        />
      </label>
      <label>
        Fill color
        <input
          type="color"
          value={object.fill}
          onChange={(e) => update({ fill: e.target.value, transparent: false })}
        />
      </label>
      <label>
        Alignment
        <select
          value={object.align}
          onChange={(e) => update({ align: e.target.value as Item['align'] })}
        >
          {['left', 'center', 'right'].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      {object.kind === 'text' && (
        <>
          <label>
            Vertical position
            <select
              value={object.vertical ?? 'top'}
              onChange={(e) => update({ vertical: e.target.value as Item['vertical'] })}
            >
              {['top', 'middle', 'bottom'].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <button aria-pressed={!!object.italic} onClick={() => update({ italic: !object.italic })}>
            Italic
          </button>
          <button
            aria-pressed={!!object.transparent}
            onClick={() => update({ transparent: !object.transparent })}
          >
            Transparent background
          </button>
        </>
      )}
      {isMedia(object) && <MediaAccessibility key={object.id} object={object} update={update} />}
      <AnimationProperties object={object} update={update} />
      <button aria-pressed={object.bold} onClick={() => update({ bold: !object.bold })}>
        Bold
      </button>
      <button onClick={() => layer(true)}>Bring to front</button>
      <button onClick={() => layer(false)}>Send to back</button>
      <button onClick={remove}>Delete object</button>
    </aside>
  );
}
