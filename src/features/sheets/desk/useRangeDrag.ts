import { useRef, type PointerEvent } from 'react';
import { address, position } from '../model';
export function useRangeDrag(select: (key: string) => void) {
  const start = useRef('');
  function key(e: PointerEvent) {
    if (
      e.pointerType !== 'mouse' ||
      e.buttons !== 1 ||
      e.shiftKey ||
      !(e.target instanceof Element) ||
      e.target.closest('a')
    )
      return '';
    return e.target.closest<HTMLElement>('[data-address]')?.dataset.address ?? '';
  }
  function drag(e: PointerEvent) {
    const now = key(e);
    if (!start.current || !now) return;
    const a = position(start.current),
      b = position(now);
    select(
      address(Math.min(a.r, b.r), Math.min(a.c, b.c)) +
        ':' +
        address(Math.max(a.r, b.r), Math.max(a.c, b.c)),
    );
  }
  return {
    onPointerDown: (e: PointerEvent) => {
      start.current = key(e);
    },
    onPointerOver: drag,
    onPointerUp: () => {
      start.current = '';
    },
    onPointerCancel: () => {
      start.current = '';
    },
  };
}
