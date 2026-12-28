import {
  Plus,
  Copy,
  Trash2,
  ArrowLeft,
  ArrowRight,
  Type,
  Square,
  Circle,
  Table2,
  ChartColumn,
  ImagePlus,
} from 'lucide-react';
const icons = { text: Type, rect: Square, ellipse: Circle, table: Table2, chart: ChartColumn };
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
      <div className="slide-tools deck-actions">
        <button
          title="Add slide"
          disabled={d.slides.length >= 100}
          onClick={() => {
            const n = slide();
            change((d) => ({ ...d, slides: [...d.slides, n] }));
            setActive(n.id);
            setSelected('');
          }}
        >
          <Plus size={17} /> Add slide
        </button>
        <button
          aria-label="Duplicate slide"
          title="Duplicate slide"
          disabled={d.slides.length >= 100}
          onClick={() => {
            const n = { ...structuredClone(s), id: crypto.randomUUID(), name: s.name + ' copy' };
            change((d) => ({ ...d, slides: [...d.slides, n] }));
            setActive(n.id);
          }}
        >
          <Copy size={17} />
        </button>
        <button
          aria-label="Delete slide"
          title="Delete slide"
          disabled={d.slides.length === 1}
          onClick={() => {
            change((d) => ({ ...d, slides: d.slides.filter((v) => v.id !== s.id) }));
            const adjacent = d.slides[d.slides.indexOf(s) + 1] ?? d.slides[d.slides.indexOf(s) - 1];
            setActive(adjacent.id);
            setSelected('');
          }}
        >
          <Trash2 size={17} />
        </button>
        {[-1, 1].map((delta) => (
          <button
            key={delta}
            title={delta < 0 ? 'Move slide earlier' : 'Move slide later'}
            aria-label={delta < 0 ? 'Move slide earlier' : 'Move slide later'}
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
            {delta < 0 ? <ArrowLeft size={17} /> : <ArrowRight size={17} />}
          </button>
        ))}
      </div>
      <div className="slide-tools deck-insert">
        {(['text', 'rect', 'ellipse', 'table', 'chart'] as const).map((kind) => {
          const Icon = icons[kind];
          return (
            <button
              key={kind}
              title={kind === 'rect' ? 'Add rectangle' : 'Add ' + kind}
              aria-label={'Add ' + kind}
              disabled={s.items.length >= 200}
              onClick={() => {
                const n = item(kind);
                edit((s) => ({ ...s, items: [...s.items, n] }));
                setSelected(n.id);
              }}
            >
              <Icon size={17} />
              <span>{kind === 'rect' ? 'Rectangle' : kind}</span>
            </button>
          );
        })}
        <MediaInsert
          disabled={busy || s.items.length >= 200}
          task={task}
          insert={(n) => {
            edit((s) => ({ ...s, items: [...s.items, n] }));
            setSelected(n.id);
          }}
        />
        <label title="Add image" className="deck-file">
          <ImagePlus size={17} />
          <span>Image</span>
          <input
            aria-label="Add image"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={busy || s.items.length >= 200}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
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
