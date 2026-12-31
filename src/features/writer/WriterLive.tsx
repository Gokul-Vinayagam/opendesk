import { EditorState, Selection } from '@tiptap/pm/state';
import type { Editor } from '@tiptap/react';
import LiveTabs from '../projects/LiveTabs';
import type { useWriter } from './useWriter';
export default function WriterLive({
  editor,
  state,
  busy,
}: {
  editor: Editor;
  state: ReturnType<typeof useWriter>;
  busy: boolean;
}) {
  return (
    <LiveTabs
      live={state.live}
      busy={busy || editor.view.composing}
      replace={(next) => {
        const view = editor.view,
          prev = view.state;
        const doc = prev.schema.nodeFromJSON(next.body);
        doc.check();
        const { head } = prev.selection;
        const pos = Math.min(head, doc.content.size);
        const selection = Selection.near(doc.resolve(pos));
        // A historical undo step from the previous version must never overwrite a peer.
        view.updateState(EditorState.create({ doc, selection, plugins: prev.plugins }));
        view.dispatch(view.state.tr.setMeta('addToHistory', false));
      }}
    />
  );
}
