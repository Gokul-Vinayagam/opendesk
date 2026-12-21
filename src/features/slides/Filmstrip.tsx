import { useRef, useState, useEffect } from 'react';
import type { Deck, Slide } from './model';
import Stage from './Stage';
import { visibleSlide } from './master';
export function Thumbnail({
  deck,
  slide,
  index,
  active,
  multi,
  select,
}: {
  deck: Deck;
  slide: Slide;
  index: number;
  active: boolean;
  multi?: boolean;
  select: (event: React.MouseEvent<HTMLButtonElement>) => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const node = ref.current!;
    const observer = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), {
      root: node.parentElement,
      rootMargin: '100px',
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (active && !multi) ref.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [active, multi]);
  return (
    <button
      ref={ref}
      aria-label={`${index + 1}. ${slide.name}${slide.section && <span className="sd-section">{slide.section}</span>}{slide.hidden ? ' (hidden)' : ''}`}
      aria-pressed={active}
      onClick={select}
    >
      <span className="deck-thumb" aria-hidden="true">
        {(visible || (active && !multi)) && (
          <Stage readonly miniature slide={visibleSlide(deck, slide)} />
        )}
      </span>
      <span className="thumb-caption">
        {slide.section && <span className="sd-section">{slide.section}</span>}
        {slide.hidden ? '−' : ''}
        {index + 1}
        <span className="thumb-name">. {slide.name}</span>
      </span>
    </button>
  );
}
export default function Filmstrip({
  deck,
  active,
  select,
}: {
  deck: Deck;
  active: string;
  select: (id: string) => void;
}) {
  return (
    <nav className="deck-film" aria-label="Slides">
      {deck.slides.map((s, i) => (
        <Thumbnail
          key={s.id}
          deck={deck}
          slide={s}
          index={i}
          active={active === s.id}
          select={() => select(s.id)}
        />
      ))}
    </nav>
  );
}
