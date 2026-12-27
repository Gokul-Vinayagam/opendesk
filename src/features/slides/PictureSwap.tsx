import { useState, useEffect, useRef } from 'react';
import type { Parts, Source } from './preserve';
function Picture({ data }: { data: Uint8Array }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [message, say] = useState('');
  useEffect(() => {
    let live = true;
    void createImageBitmap(new Blob([data.slice().buffer]))
      .then((bitmap) => {
        if (live && ref.current) {
          const scale = Math.min(176 / bitmap.width, 96 / bitmap.height);
          const el = ref.current;
          el.width = Math.max(1, Math.round(bitmap.width * scale));
          el.height = Math.max(1, Math.round(bitmap.height * scale));
          el.getContext('2d')?.drawImage(bitmap, 0, 0, el.width, el.height);
          say(bitmap.width + ' × ' + bitmap.height);
        }
        bitmap.close();
      })
      .catch(() => {
        if (live) say('Preview unavailable');
      });
    return () => {
      live = false;
    };
  }, [data]);
  return (
    <figure>
      <canvas ref={ref} width={1} height={1} />
      <figcaption>{message}</figcaption>
    </figure>
  );
}
export default function PictureSwap({
  source,
  images,
  busy,
  onChange,
}: {
  source: Source;
  images: Parts;
  busy: boolean;
  onChange: (next: Parts) => void;
}) {
  const [path, choose] = useState(''),
    [issue, warn] = useState(''),
    [pending, set] = useState<Uint8Array>(),
    [working, lock] = useState(false);
  if (source.format === 'xlsx') return null;
  const paths = Object.keys(source.entries).filter(
    (p) =>
      /^(word|ppt)\/media\/[^/]+\.(png|jpe?g)$/i.test(p) && source.entries[p].length <= 10000000,
  );
  if (!paths.length) return null;
  const png = path.toLowerCase().endsWith('.png');
  async function read(file: File) {
    lock(true);
    warn('');
    set(undefined);
    try {
      if (file.size > 10000000) throw Error('Choose an image up to 10 MB.');
      const bytes = new Uint8Array(await file.arrayBuffer());
      const signature = png ? [137, 80, 78, 71, 13, 10, 26, 10] : [255, 216, 255];
      if (!signature.every((n, i) => n === bytes[i]))
        throw Error('Choose the same image format as the original.');
      const bitmap = await createImageBitmap(file);
      const pixels = bitmap.width * bitmap.height;
      bitmap.close();
      if (pixels > 16000000) throw Error('Choose an image up to 16 megapixels.');
      set(bytes);
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Cannot decode this image.');
    } finally {
      lock(false);
    }
  }
  return (
    <details className="copy-batch">
      <summary>Replace pictures ({Object.keys(images).length} changed)</summary>
      <p>
        Replacing a shared picture changes every use in the copy. The frame and crop stay in place.
        Match the original aspect ratio. Image metadata is retained.
      </p>
      <fieldset disabled={busy || working}>
        <select
          aria-label="Embedded picture"
          value={path}
          onChange={(e) => {
            choose(e.target.value);
            warn('');
            set(undefined);
          }}
        >
          <option value="">Choose picture</option>
          {paths.map((p) => (
            <option key={p} value={p}>
              {p}
              {images[p] ? ' •' : ''}
            </option>
          ))}
        </select>
        {path && (
          <>
            <Picture data={images[path] ?? source.entries[path]} />
            <label>
              Choose {png ? 'PNG' : 'JPEG'}
              <input
                key={path}
                type="file"
                accept={png ? 'image/png' : 'image/jpeg'}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void read(f);
                  e.target.value = '';
                }}
              />
            </label>
            {pending && (
              <>
                <Picture data={pending} />
                <button
                  onClick={() => {
                    onChange({ ...images, [path]: pending });
                    set(undefined);
                  }}
                >
                  Use picture
                </button>
              </>
            )}
            {images[path] && (
              <button
                onClick={() => {
                  const next = { ...images };
                  delete next[path];
                  set(undefined);
                  onChange(next);
                }}
              >
                Restore picture
              </button>
            )}
          </>
        )}
      </fieldset>
      {issue && <p role="alert">{issue}</p>}
    </details>
  );
}
