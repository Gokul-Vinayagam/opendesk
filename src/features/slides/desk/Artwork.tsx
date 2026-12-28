import type { Item } from '../model';
import { paths } from './shapes';
export function Artwork({ object: o }: { object: Item }) {
  return (
    <>
      <svg
        width="100%"
        height="100%"
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d={paths[o.shape!]} fill={o.fill} />
      </svg>
      {o.text && <span style={{ position: 'relative' }}>{o.text}</span>}
    </>
  );
}
export function TextBuild({ o, start }: { o: Item; start: number }) {
  const parts = o.text.split(o.reveal === 'words' ? /(\s+)/ : /(\n)/);
  const count = parts.filter((x) => x.trim()).length;
  const time = o.animation!.duration;
  let n = 0;
  if (count > 400) return <span>{o.text}</span>;
  return (
    <span>
      {parts.map((word, i) =>
        word.trim() ? (
          <span
            className="sd-reveal"
            key={i}
            style={{
              animationDuration: time * 0.35 + 's',
              animationDelay: start + time * 0.65 * (n++ / Math.max(1, count - 1)) + 's',
            }}
          >
            {word}
          </span>
        ) : (
          word
        ),
      )}
    </span>
  );
}
