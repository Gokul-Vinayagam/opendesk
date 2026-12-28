import { useEffect } from 'react';
import { warm } from '../../app/intent';
export function usePanelPreload() {
  useEffect(() => {
    // Prime the command palette after the first paint, without blocking typing.
    const load = () => warm(() => import('./desk/Panel'));
    if (typeof requestIdleCallback === 'undefined') {
      const id = window.setTimeout(load, 350);
      return () => window.clearTimeout(id);
    }
    const handle = requestIdleCallback(load, { timeout: 1200 });
    return () => cancelIdleCallback(handle);
  }, []);
}
