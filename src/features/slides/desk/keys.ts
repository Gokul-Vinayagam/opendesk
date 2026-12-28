import { useEffect } from 'react';
export function useKeys(
  host: React.RefObject<HTMLDialogElement>,
  previous: () => void,
  next: () => void,
  safeExit: () => void,
) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLElement &&
        (e.target.closest('dialog') !== host.current ||
          (e.key === ' ' && e.target.closest('button')))
      )
        return;
      if (
        e.key !== 'Escape' &&
        e.target instanceof HTMLElement &&
        (['AUDIO', 'VIDEO', 'INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) ||
          e.target.hasAttribute('data-ink-canvas'))
      )
        return;
      if (['ArrowRight', ' ', 'PageDown'].includes(e.key)) {
        e.preventDefault();
        next();
      }
      if (['ArrowLeft', 'PageUp'].includes(e.key)) {
        e.preventDefault();
        previous();
      }
      if (e.key === 'Escape') safeExit();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [host, previous, next, safeExit]);
}
