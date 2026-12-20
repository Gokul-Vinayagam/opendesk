import type { Item } from './model';
export const mediaTypes = {
  wav: 'audio/wav',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  mp4: 'video/mp4',
  webm: 'video/webm',
} as const;
export const isMedia = (o: Item) => o.kind === 'audio' || o.kind === 'video';
export function mediaExtension(src: string) {
  return (Object.keys(mediaTypes) as (keyof typeof mediaTypes)[]).find((k) =>
    src.startsWith(`data:${mediaTypes[k]};base64,`),
  );
}
export function validateMedia(o: Item) {
  const ext = mediaExtension(o.src);
  if (
    !ext ||
    !o.src.startsWith(`data:${o.kind}/`) ||
    !/^data:[^;]+;base64,[A-Za-z0-9+/]+={0,2}$/.test(o.src) ||
    o.src.length > 10_700_000
  )
    throw new Error('Media must be embedded WAV, MP3, OGG, MP4 or WEBM, up to 8 MB per file.');
  if (
    o.poster !== undefined &&
    (!/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(o.poster) || o.poster.length > 2_000_000)
  )
    throw new Error('A video poster must be a local PNG under 1.5 MB.');
}
export async function readMedia(file: File, signal: AbortSignal, embedded?: string) {
  if (file.size > 8_000_000)
    throw new Error('Media is limited to 8 MB per file; the whole project is limited to 30 MB.');
  const ext = file.name.split('.').pop()?.toLowerCase() as keyof typeof mediaTypes;
  const type = mediaTypes[ext];
  if (!Object.hasOwn(mediaTypes, ext)) throw new Error('Choose WAV, MP3, OGG, MP4 or WEBM media.');
  const video = type.startsWith('video/');
  const player = document.createElement(video ? 'video' : 'audio');
  if (!player.canPlayType(type))
    throw new Error('This browser cannot decode that media format. Try MP4 video or WAV audio.');
  signal.throwIfAborted();
  const url = URL.createObjectURL(file);
  try {
    await new Promise<void>((resolve, reject) => {
      const clean = () => {
        clearTimeout(timer);
        signal.removeEventListener('abort', abort);
        player.onloadeddata = null;
        player.onloadedmetadata = null;
        player.onerror = null;
      };
      const abort = () => {
        clean();
        reject(new DOMException('Cancelled', 'AbortError'));
      };
      const timer = setTimeout(() => {
        clean();
        reject(new Error('Media decoding timed out. Try a smaller file or another codec.'));
      }, 15000);
      player.onloadedmetadata = () => {
        if (
          player instanceof HTMLVideoElement &&
          player.videoWidth * player.videoHeight > 20_000_000
        ) {
          clean();
          reject(new Error('Video exceeds 20 megapixels per frame.'));
        }
      };
      player.onloadeddata = () => {
        clean();
        resolve();
      };
      player.onerror = () => {
        clean();
        reject(new Error('The media is corrupt or its codec is unsupported by this browser.'));
      };
      signal.addEventListener('abort', abort, { once: true });
      player.preload = 'auto';
      player.muted = true;
      player.src = url;
      player.load();
    });
    signal.throwIfAborted();
    let poster: string | undefined;
    let width = 600,
      height = 160;
    if (player instanceof HTMLVideoElement) {
      if (!player.videoWidth || !player.videoHeight)
        throw new Error('Video has no readable frames.');
      const fit = Math.min(600 / player.videoWidth, 400 / player.videoHeight);
      width = player.videoWidth * fit;
      height = player.videoHeight * fit;
      const canvas = document.createElement('canvas');
      const ratio = Math.min(640 / player.videoWidth, 360 / player.videoHeight, 1);
      canvas.width = Math.round(player.videoWidth * ratio);
      canvas.height = Math.round(player.videoHeight * ratio);
      canvas.getContext('2d')!.drawImage(player, 0, 0, canvas.width, canvas.height);
      poster = canvas.toDataURL('image/png');
      canvas.width = canvas.height = 0;
    }
    const src =
      embedded ??
      (await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        const abort = () => reader.abort();
        reader.onloadend = () => signal.removeEventListener('abort', abort);
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Media could not be read.'));
        reader.onabort = () => reject(new DOMException('Cancelled', 'AbortError'));
        signal.addEventListener('abort', abort, { once: true });
        reader.readAsDataURL(new Blob([file], { type }));
      }));
    signal.throwIfAborted();
    return { src, poster, width, height, kind: video ? ('video' as const) : ('audio' as const) };
  } finally {
    player.pause();
    player.removeAttribute('src');
    player.load();
    URL.revokeObjectURL(url);
  }
}
