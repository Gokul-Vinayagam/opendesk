import { useState, useEffect, useRef } from 'react';
import type { Item } from './model';
export default function MediaVisual({ object: o, playing }: { object: Item; playing: boolean }) {
  const [error, setError] = useState(false);
  const player = useRef<HTMLMediaElement | null>(null);
  useEffect(() => {
    const media = player.current;
    return () => {
      media?.pause();
    };
  }, [playing]);
  if (error)
    return (
      <span role="alert">
        This browser cannot play {o.text}. The embedded original is retained.
      </span>
    );
  if (playing)
    return o.kind === 'video' ? (
      <video
        ref={(node) => {
          player.current = node;
        }}
        aria-label={o.text || 'Slide video'}
        src={o.src}
        poster={o.poster}
        controls
        playsInline
        preload="metadata"
        onError={() => setError(true)}
      />
    ) : (
      <audio
        ref={(node) => {
          player.current = node;
        }}
        aria-label={o.text || 'Slide audio'}
        src={o.src}
        controls
        preload="metadata"
        onError={() => setError(true)}
      />
    );
  return o.poster ? (
    <img src={o.poster} alt={'Video: ' + o.text} draggable={false} />
  ) : (
    <span className="slide-media-label">Audio: {o.text}</span>
  );
}
