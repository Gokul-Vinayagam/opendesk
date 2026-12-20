import { useEffect } from 'react';
import type { useSheetEditor } from './useSheetEditor';
export function useSheetShortcuts(e: ReturnType<typeof useSheetEditor>) {
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      const k = event.key.toLowerCase();
      if (k === 's') {
        event.preventDefault();
        e.commit();
        void e.state.flush();
      }
      if (k === 'z' && !(event.target instanceof HTMLInputElement)) {
        event.preventDefault();
        e.history(!event.shiftKey);
      }
      if (k === 'y') {
        event.preventDefault();
        e.history(false);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
}
