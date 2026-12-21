import { useTools } from './context';
import type { Editor } from '@tiptap/core';
// A previous image may still be selected when a dialog opens on touch devices.
export function insertPicture(e: Editor, src: string, alt: string) {
  return (
    !e.isDestroyed &&
    e.commands.insertContentAt(e.state.selection.to, { type: 'image', attrs: { src, alt } })
  );
}
export function usePicture() {
  const { e, close, panel, report } = useTools();
  return (src: string, alt = panel) => {
    if (src.length > 8000000) return report('Choose a smaller image.');
    if (insertPicture(e, src, alt)) close();
    else report('Put the cursor in a paragraph first.');
  };
}
