import { scenePixels } from './exports';
import type { Deck } from './model';
import {
  dimensions,
  storyboard,
  type MovieOptions,
  type MovieReply,
  type MovieRequest,
} from './movie';

function createWorker() {
  return new Worker(new URL('./movie.worker.ts', import.meta.url), { type: 'module' });
}
function request(worker: Worker, request: MovieRequest, signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<MovieReply>((resolve, reject) => {
    function done() {
      signal.removeEventListener('abort', cancel);
      worker.onmessage = null;
      worker.onerror = null;
      clearTimeout(timeout);
    }
    const cancel = () => {
      done();
      reject(new DOMException('Cancelled', 'AbortError'));
    };
    const fail = () => {
      done();
      reject(new Error('Movie encoder unavailable. Reload and try a shorter presentation.'));
    };
    const timeout = setTimeout(fail, 45000);
    signal.addEventListener('abort', cancel, { once: true });
    worker.onerror = fail;
    worker.onmessage = ({ data }: MessageEvent<MovieReply>) => {
      done();
      if (data.error) reject(new Error(data.error));
      else resolve(data);
    };
    try {
      worker.postMessage(request, request.type === 'frame' ? [request.pixels.buffer] : []);
    } catch {
      fail();
    }
  });
}
export async function availableMovieCodec(
  signal: AbortSignal,
  size: { width: number; height: number },
) {
  const worker = createWorker();
  try {
    return (await request(worker, { type: 'probe', size }, signal)).codec ?? 'gif';
  } finally {
    worker.terminate();
  }
}

export async function exportMovie(
  deck: Deck,
  host: HTMLElement,
  options: MovieOptions,
  signal: AbortSignal,
  progress: (s: string) => void,
) {
  const { scenes } = storyboard(deck, options);
  const gif = options.format === 'gif';
  const size = dimensions(options.format, deck);
  const worker = createWorker();
  try {
    for (const [i, scene] of scenes.entries()) {
      progress('Rendering slide ' + scene.number + ' · scene ' + (i + 1) + ' of ' + scenes.length);
      const pixels = await scenePixels(host, scene.slide, signal, deck, size);
      progress(
        'Encoding ' + (gif ? 'GIF' : 'MP4') + ' · scene ' + (i + 1) + ' of ' + scenes.length,
      );
      const last = i === scenes.length - 1;
      const { result } = await request(
        worker,
        {
          type: 'frame',
          size,
          pixels,
          options,
          duration: scene.duration,
          transition: scene.transition,
          last,
        },
        signal,
      );
      signal.throwIfAborted();
      if (last && result) {
        const header = new TextDecoder().decode(new Uint8Array(result, 0, 8));
        if (gif ? !header.startsWith('GIF89a') : !header.endsWith('ftyp')) break;
        return new Blob([result], { type: gif ? 'image/gif' : 'video/mp4' });
      }
    }
    throw new Error('Incomplete movie. No copy was saved.');
  } finally {
    worker.terminate();
  }
}
