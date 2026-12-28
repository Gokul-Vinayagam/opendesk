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
  useEffect(() => {
    const video = player.current;
    if (!(video instanceof HTMLVideoElement) || !o.captions?.length) return;
    const track =
      Array.from(video.textTracks).find((t) => t.kind === 'captions') ??
      video.addTextTrack('captions', 'Captions', o.captionLanguage ?? 'en');
    for (const cue of o.captions) track.addCue(new VTTCue(cue.start, cue.end, cue.text));
    track.mode = 'showing';
    return () => {
      for (const cue of Array.from(track.cues ?? [])) track.removeCue(cue);
      track.mode = 'disabled';
    };
  }, [playing, o.captions, o.captionLanguage]);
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
