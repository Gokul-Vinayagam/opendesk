import { useState, type SetStateAction } from 'react';
import type { Mark } from '../studioTypes';
const empty = () => ({ items: [] as Mark[], undo: [] as Mark[][], redo: [] as Mark[][] });
export function useMarks() {
  const [state, set] = useState(empty);
  function setMarks(value: SetStateAction<Mark[]>) {
    set((prev) => ({
      items: typeof value === 'function' ? value(prev.items) : value,
      undo: [...prev.undo.slice(-29), prev.items],
      redo: [],
    }));
  }
  const history = (back: boolean) =>
    set((prev) => {
      const from = back ? 'undo' : 'redo',
        to = back ? 'redo' : 'undo';
      const items = prev[from].at(-1);
      return items
        ? ({
            items,
            [from]: prev[from].slice(0, -1),
            [to]: [...prev[to], prev.items],
          } as typeof prev)
        : prev;
    });
  return {
    marks: state.items,
    setMarks,
    clear: () => set(empty()),
    history,
    canUndo: !!state.undo.length,
    canRedo: !!state.redo.length,
  };
}
