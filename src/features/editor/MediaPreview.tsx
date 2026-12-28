import { useRef, useEffect, useState } from 'react';
import type { StoredFile } from '../../lib/storage';

export default function MediaPreview({ file }: { file: StoredFile }) {
  const video = useRef<HTMLVideoElement>(null),
    gif = useRef<HTMLImageElement>(null);
  const [playing, setPlaying] = useState(false),
    [error, setError] = useState(false);
  const movie = file.type === 'video/mp4';
  useEffect(() => {
    const target = movie ? video.current : gif.current;
    if (!target || error) return;
    const url = URL.createObjectURL(file.blob);
    target.src = url;
    return () => {
      target.removeAttribute('src');
      if (target instanceof HTMLVideoElement) target.load();
      URL.revokeObjectURL(url);
    };
  }, [file, movie, playing, error]);
  return (
    <section className="file-media">
      <h2>{file.name}</h2>
      {error ? (
        <p role="alert">
          This browser cannot preview this file. Download the original to open it in another player.
        </p>
      ) : movie ? (
        <video
          ref={video}
          aria-label={file.name}
          preload="metadata"
          playsInline
          controls
          onError={() => setError(true)}
        />
      ) : (
        <>
          <button className="primary-button" onClick={() => setPlaying(!playing)}>
            {playing ? 'Stop GIF' : 'Play GIF'}
          </button>
          {playing && <img ref={gif} alt={file.name} onError={() => setError(true)} />}
        </>
      )}
    </section>
  );
}
