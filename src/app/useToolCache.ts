import { useEffect } from 'react';
import { warm } from './intent';
const modules = {
  sheets: [
    () => import('../features/sheets/Charts'),
    () => import('../features/sheets/desk/Media'),
    () => import('../features/sheets/desk/Output'),
  ],
  slides: [
    () => import('../features/slides/desk/Shared'),
    () => import('../features/slides/DataVisual'),
  ],
};
export function useToolCache(studio: keyof typeof modules) {
  useEffect(() => {
    const connection = (
      navigator as Navigator & { connection?: { effectiveType?: string; saveData?: boolean } }
    ).connection;
    if (connection?.saveData || ['2g', 'slow-2g', '3g'].includes(connection?.effectiveType ?? ''))
      return;
    let stopped = false,
      handle = 0,
      index = 0;
    const idle = typeof requestIdleCallback === 'function';
    function schedule() {
      if (stopped || index >= modules[studio].length) return;
      handle = idle ? requestIdleCallback(load) : window.setTimeout(load, 800);
    }
    function load() {
      if (stopped || document.hidden) return;
      const next = modules[studio][index++];
      warm(() => next().finally(schedule));
    }
    schedule();
    return () => {
      stopped = true;
      if (idle) cancelIdleCallback(handle);
      else clearTimeout(handle);
    };
  }, [studio]);
}
