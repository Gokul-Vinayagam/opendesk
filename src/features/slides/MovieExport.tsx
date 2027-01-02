import { Film, X } from 'lucide-react';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { availableMovieCodec, exportMovie } from './movieExport';
import {
  dimensions,
  blends,
  storyboard,
  type Format,
  type MovieOptions,
  type Blend,
} from './movie';
import type { Deck } from './model';
import './movie.css';

function estimate(deck: Deck, options: MovieOptions) {
  try {
    const plan = storyboard(deck, options);
    return {
      summary:
        plan.scenes.length + ' scenes · ' + Number((plan.total / 1000).toFixed(1)) + ' seconds',
      media: plan.media,
    };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Select a shorter deck.' };
  }
}
export default function MovieExport({
  deck,
  busy,
  host,
  task,
  save,
  progress,
}: {
  deck: Deck;
  busy: boolean;
  host: RefObject<HTMLDivElement>;
  task: (fn: (signal: AbortSignal) => Promise<void>) => Promise<void>;
  save: (b: Blob, name: string) => Promise<void>;
  progress: (s: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [encoder, setEncoder] = useState<{ format: Format; width: number; height: number }>(),
    [error, setError] = useState('');
  const [options, setOptions] = useState<MovieOptions>({
    format: 'gif',
    seconds: 3,
    timed: true,
    steps: true,
    transition: 'Fade',
    loop: true,
  });
  const [open, setOpen] = useState(false);
  const { width, height } = dimensions('avc', deck);
  const codec = encoder?.width === width && encoder.height === height ? encoder.format : undefined;
  const gifSize = dimensions('gif', deck);
  useEffect(() => {
    if (!open || codec) return;
    const ctrl = new AbortController();
    void availableMovieCodec(ctrl.signal, { width, height })
      .then((format) => {
        if (!ctrl.signal.aborted) {
          setEncoder({ format, width, height });
          setOptions((o) => (encoder && o.format === 'gif' ? o : { ...o, format }));
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted)
          setError('Could not load the local encoder. Reopen this dialog to retry.');
      });
    return () => ctrl.abort();
  }, [open, width, height, codec, encoder]);
  const info: { media?: boolean; summary?: string; error?: string } = open
    ? estimate(deck, options)
    : {};
  const gif = options.format === 'gif';
  function start() {
    dialog.current?.close();
    void task(async (signal) => {
      if (!host.current) throw new Error('Reopen the deck and retry.');
      try {
        const output = await exportMovie(deck, host.current, options, signal, progress);
        signal.throwIfAborted();
        await save(output, deck.name + (gif ? '.gif' : '.mp4'));
      } catch (e) {
        progress('');
        throw e;
      }
    });
  }
  return (
    <>
      <button
        disabled={busy}
        onClick={() => {
          setError('');
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        <Film size={17} />
        Export movie
      </button>
      <dialog
        className="movie-panel"
        ref={dialog}
        aria-label="Export movie"
        onClose={() => setOpen(false)}
      >
        <div>
          <h2>Export movie</h2>
          <button
            title="Close movie settings"
            aria-label="Close movie settings"
            onClick={() => dialog.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        {error ? (
          <p role="alert">{error}</p>
        ) : !codec ? (
          <p role="status">Checking local encoders…</p>
        ) : (
          <>
            <label>
              Movie format
              <select
                value={options.format}
                onChange={(e) => setOptions({ ...options, format: e.target.value as Format })}
              >
                {codec !== 'gif' && (
                  <option value={codec}>
                    MP4 · {codec === 'avc' ? 'H.264' : 'VP9'} · {width} × {height}
                  </option>
                )}
                <option value="gif">
                  GIF · {gifSize.width} × {gifSize.height}
                </option>
              </select>
            </label>
            {codec === 'gif' && <p>MP4 needs a browser with local H.264 or VP9 encoding.</p>}
            {options.format === 'vp9' && (
              <p>This device uses VP9. Some MP4 players require H.264.</p>
            )}
            <div>
              <label>
                Seconds per scene
                <input
                  type="number"
                  min="1"
                  max="60"
                  step="0.1"
                  value={options.seconds || ''}
                  onChange={(e) => setOptions({ ...options, seconds: e.target.valueAsNumber || 0 })}
                />
              </label>
              <label>
                Movie transition
                <select
                  value={options.transition}
                  onChange={(e) => setOptions({ ...options, transition: e.target.value as Blend })}
                >
                  {blends.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              <input
                type="checkbox"
                checked={options.timed}
                onChange={(e) => setOptions({ ...options, timed: e.target.checked })}
              />
              Use slide timings where set
            </label>
            <label>
              <input
                type="checkbox"
                checked={options.steps}
                onChange={(e) => setOptions({ ...options, steps: e.target.checked })}
              />
              Show each click step
            </label>
            {gif && (
              <label>
                <input
                  type="checkbox"
                  checked={options.loop}
                  onChange={(e) => setOptions({ ...options, loop: e.target.checked })}
                />
                Loop GIF
              </label>
            )}
            <p>
              Silent slideshow of visible slides. Each step shows its finished objects. The selected
              transition replaces slide effects. Click steps fade or cut.
            </p>
            {info.media && (
              <p>
                <strong>Media stays static.</strong> Video uses posters and audio uses labels.
              </p>
            )}
            <div>
              <strong role="status">{info.summary ?? info.error}</strong>
              <button className="primary-button" disabled={busy || !!info.error} onClick={start}>
                Create {gif ? 'GIF' : 'MP4'}
              </button>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
