import MediaInsert from './MediaInsert';
import { item, slide, type Deck, type Slide } from './model';
export default function SlideTools({
  d,
  s,
  change,
  edit,
  setActive,
  setSelected,
  busy,
  task,
}: {
  d: Deck;
  s: Slide;
  change: (fn: (d: Deck) => Deck) => void;
  edit: (fn: (s: Slide) => Slide) => void;
  setActive: (id: string) => void;
  setSelected: (id: string) => void;
  busy: boolean;
  task: (fn: (signal: AbortSignal) => Promise<void>) => Promise<void>;
}) {
  return (
    <>
      <div className="slide-tools">
        <button
          disabled={d.slides.length >= 100}
          onClick={() => {
            const n = slide();
            change((d) => ({ ...d, slides: [...d.slides, n] }));
            setActive(n.id);
            setSelected('');
          }}
        >
          Add slide
        </button>
        <button
          disabled={d.slides.length >= 100}
          onClick={() => {
            const n = { ...structuredClone(s), id: crypto.randomUUID(), name: s.name + ' copy' };
            change((d) => ({ ...d, slides: [...d.slides, n] }));
            setActive(n.id);
          }}
        >
          Duplicate slide
        </button>
        <button
          disabled={d.slides.length === 1}
          onClick={() => {
            change((d) => ({ ...d, slides: d.slides.filter((v) => v.id !== s.id) }));
            setActive('');
          }}
        >
          Delete slide
        </button>
        {[-1, 1].map((delta) => (
          <button
            key={delta}
            disabled={
              delta < 0 ? d.slides.indexOf(s) === 0 : d.slides.indexOf(s) === d.slides.length - 1
            }
            onClick={() =>
              change((d) => {
                const list = [...d.slides],
                  i = list.indexOf(s);
                [list[i], list[i + delta]] = [list[i + delta], list[i]];
                return { ...d, slides: list };
              })
            }
          >
            {delta < 0 ? 'Move slide earlier' : 'Move slide later'}
          </button>
        ))}
      </div>
      <nav className="slide-thumbnails" aria-label="Slides">
        {d.slides.map((v, i) => (
          <button
            key={v.id}
            aria-pressed={v.id === s.id}
            onClick={() => {
              setActive(v.id);
              setSelected('');
            }}
          >
            {i + 1}. {v.name}
          </button>
        ))}
      </nav>
      <div className="slide-tools">
        {(['text', 'rect', 'ellipse', 'table', 'chart'] as const).map((kind) => (
          <button
            key={kind}
            disabled={s.items.length >= 200}
            onClick={() => {
              const n = item(kind);
              edit((s) => ({ ...s, items: [...s.items, n] }));
              setSelected(n.id);
            }}
          >
            Add {kind}
          </button>
        ))}
        <MediaInsert
          disabled={busy || s.items.length >= 200}
          task={task}
          insert={(n) => {
            edit((s) => ({ ...s, items: [...s.items, n] }));
            setSelected(n.id);
          }}
        />
        <label>
          Add image
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={busy || s.items.length >= 200}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              void task(async (signal) => {
                if (f.size > 5_000_000) throw new Error('Images are limited to 5 MB.');
                const b = await createImageBitmap(f);
                try {
                  if (b.width * b.height > 20_000_000)
                    throw new Error('Image exceeds 20 megapixels.');
                  signal.throwIfAborted();
                  const src = await new Promise<string>((resolve, reject) => {
                    const r = new FileReader();
                    r.onload = () => resolve(String(r.result));
                    r.onerror = () => reject(new Error('Image could not be read.'));
                    r.readAsDataURL(f);
                  });
                  signal.throwIfAborted();
                  const n = {
                    ...item('image'),
                    src,
                    width: b.width * Math.min(600 / b.width, 400 / b.height, 1),
                    height: b.height * Math.min(600 / b.width, 400 / b.height, 1),
                    text: f.name,
                  };
                  edit((s) => ({ ...s, items: [...s.items, n] }));
                  setSelected(n.id);
                } finally {
                  b.close();
                }
              });
            }}
          />
        </label>
      </div>
    </>
  );
}
