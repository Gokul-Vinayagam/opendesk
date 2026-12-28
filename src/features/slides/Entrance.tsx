import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type { Item } from './model';
import { frames } from './transitions';
export default function Entrance({
  object,
  start,
  children,
}: {
  object: Item;
  start?: number;
  children: ReactNode;
}) {
  const host = useRef<HTMLSpanElement>(null);
  const a = object.animation;
  const css = a?.effect === 'slide' || a?.effect === 'fade' || a?.effect === 'zoom';
  useLayoutEffect(() => {
    if (
      start === undefined ||
      css ||
      !a ||
      a.effect === 'slide' ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const animation = host.current!.animate(frames(a.effect), {
      duration: a.duration * 1000,
      delay: start * 1000,
      easing: a.easing ?? 'ease',
      fill: 'both',
    });
    return () => animation.cancel();
  }, [a, start, css]);
  return (
    <span
      ref={host}
      className="slide-object-content"
      style={{
        background:
          object.kind === 'image' || object.shape || object.transparent
            ? 'transparent'
            : object.fill,
        ...(object.kind === 'text'
          ? ({
              display: 'flex',
              flexDirection: 'column',
              justifyContent:
                object.vertical === 'middle'
                  ? 'center'
                  : object.vertical === 'bottom'
                    ? 'flex-end'
                    : 'flex-start',
            } as const)
          : {}),
        borderRadius: object.kind === 'ellipse' ? '50%' : 0,
        animation:
          start !== undefined && a && css
            ? `object-${a.effect} ${a.duration}s ${a.easing ?? 'ease'} ${start}s both`
            : undefined,
      }}
    >
      {children}
    </span>
  );
}
