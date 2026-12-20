import { useState } from 'react';
import { PaintRoller, ClipboardPaste, Copy, Scissors } from 'lucide-react';
import type { Editor } from '@tiptap/core';
import Tool from './Tool';
import { safeHtml } from './sanitize';
const marks = [
  'bold',
  'italic',
  'underline',
  'strike',
  'highlight',
  'textStyle',
  'subscript',
  'superscript',
];
export default function ClipboardTools({
  editor: e,
  error,
}: {
  editor: Editor;
  error: (msg: string) => void;
}) {
  const [brush, setBrush] = useState<{ name: string; attrs: Record<string, unknown> }[]>();
  const paint = () => {
    if (!brush) {
      setBrush(
        marks.filter((m) => e.isActive(m)).map((name) => ({ name, attrs: e.getAttributes(name) })),
      );
      return;
    }
    const chain = e.chain().focus();
    for (const mark of marks) chain.unsetMark(mark);
    for (const m of brush) chain.setMark(m.name, m.attrs);
    chain.run();
    setBrush(undefined);
  };
  const clipboard = async (kind: 'cut' | 'copy' | 'paste') => {
    error('');
    const before = e.state;
    try {
      if (kind === 'paste') {
        const text = await navigator.clipboard.readText();
        if (!text) throw new Error();
        if (before.doc !== e.state.doc || !before.selection.eq(e.state.selection)) {
          error('Selection changed. Paste again.');
          return;
        }
        e.chain()
          .focus()
          .insertContent(
            safeHtml(
              text
                .replaceAll('&', '&amp;')
                .replaceAll('<', '&lt;')
                .replaceAll('>', '&gt;')
                .replaceAll('\n', '<br>'),
            ),
          )
          .run();
      } else {
        const { from, to } = before.selection;
        if (
          kind === 'cut' &&
          (!before.selection.$from.sameParent(before.selection.$to) ||
            before.selection.content().content.content.some((n) => !n.isText))
        )
          throw new Error();
        const text = before.doc.textBetween(from, to, '\n');
        if (!text) throw new Error();
        await navigator.clipboard.writeText(text);
        if (kind === 'cut' && before.doc === e.state.doc && before.selection.eq(e.state.selection))
          e.chain().focus().deleteSelection().run();
      }
    } catch {
      error(
        'Use your device’s ' +
          kind +
          ' command for rich content or when clipboard access is unavailable.',
      );
    }
  };
  return (
    <div className="w-group w-clip">
      <Tool icon={ClipboardPaste} label="Paste plain text" press={() => void clipboard('paste')} />
      <Tool
        icon={Scissors}
        label="Cut plain text"
        disabled={e.state.selection.empty}
        press={() => void clipboard('cut')}
      />
      <Tool
        icon={Copy}
        label="Copy plain text"
        disabled={e.state.selection.empty}
        press={() => void clipboard('copy')}
      />
      <Tool
        icon={PaintRoller}
        active={!!brush}
        label={brush ? 'Apply copied formatting' : 'Copy formatting'}
        press={paint}
      />
    </div>
  );
}
