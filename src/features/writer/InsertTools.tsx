import { useRef, useState } from 'react';
import type { Editor } from '@tiptap/core';
import {
  Table2,
  Image,
  Link,
  NotebookPen,
  Omega,
  Unlink,
  Minus,
  TextCursorInput,
  RectangleHorizontal,
  Circle,
  ListTree,
  FilePlus2,
  BetweenHorizontalStart,
} from 'lucide-react';
import { insertPicture } from './desk/picture';
import WriterDialog from './WriterDialog';
import { outline, notes } from './inspect';
export default function InsertTools({
  editor: e,
  error,
}: {
  editor: Editor;
  error: (message: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dialog, setDialog] = useState('');
  const [text, setText] = useState('');
  const image = async (file: File) => {
    try {
      if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type) || file.size > 8_000_000)
        throw new Error('Choose a PNG, JPEG, WebP or GIF image up to 8 MB.');
      const data = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = () => reject(new Error('Could not read the image.'));
        r.readAsDataURL(file);
      });
      if (!insertPicture(e, data, file.name)) throw Error('Put the cursor in a paragraph first.');
    } catch (err) {
      error(err instanceof Error ? err.message : 'Image import failed.');
    }
  };
  const insert = () => {
    if (dialog === 'Link') {
      if (!/^(https?:|mailto:|#)/i.test(text)) {
        error('Use an https://, http://, mailto: or # link.');
        return;
      }
      e.chain().focus().extendMarkRange('link').setLink({ href: text }).run();
    } else if (dialog === 'Note') {
      e.chain()
        .focus()
        .insertContent({
          type: 'note',
          attrs: { text, number: Math.max(0, ...notes(e).map((n) => n.number)) + 1 },
        })
        .run();
    } else e.chain().focus().insertContent({ type: 'text', text }).run();
    setDialog('');
  };
  return (
    <>
      <button
        onClick={() =>
          e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
        }
      >
        <Table2 size={21} />
        Table
      </button>
      <button onClick={() => input.current?.click()}>
        <Image size={21} />
        Image
      </button>
      {['Link', 'Note', 'Symbol'].map((name) => (
        <button
          key={name}
          onClick={() => {
            setText(name === 'Symbol' ? '©' : '');
            setDialog(name);
          }}
        >
          {name === 'Link' ? (
            <Link size={21} />
          ) : name === 'Note' ? (
            <NotebookPen size={21} />
          ) : (
            <Omega size={21} />
          )}
          {name}
        </button>
      ))}
      <button onClick={() => e.chain().focus().unsetLink().run()}>
        <Unlink size={21} />
        Remove link
      </button>
      <button onClick={() => e.chain().focus().setHorizontalRule().run()}>
        <Minus size={21} />
        Horizontal rule
      </button>
      <button
        onClick={() =>
          e
            .chain()
            .focus()
            .insertContent({
              type: 'textBox',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Text box' }] }],
            })
            .run()
        }
      >
        <TextCursorInput size={21} />
        Text box
      </button>
      {['rectangle', 'ellipse'].map((kind) => (
        <button
          key={kind}
          onClick={() => e.chain().focus().insertContent({ type: 'shape', attrs: { kind } }).run()}
        >
          {kind === 'ellipse' ? <Circle size={21} /> : <RectangleHorizontal size={21} />}
          {kind === 'ellipse' ? 'Ellipse' : 'Rectangle'}
        </button>
      ))}
      <button
        onClick={() => {
          const entries = outline(e).map((h) => h.text);
          if (e.isActive('contents'))
            e.chain().focus().updateAttributes('contents', { entries }).run();
          else e.chain().focus().insertContent({ type: 'contents', attrs: { entries } }).run();
        }}
      >
        <ListTree size={21} />
        Table of contents
      </button>
      <button onClick={() => e.chain().focus().insertContent({ type: 'pageBreak' }).run()}>
        <FilePlus2 size={21} />
        Page break
      </button>
      <button onClick={() => e.chain().focus().insertContent({ type: 'sectionBreak' }).run()}>
        <BetweenHorizontalStart size={21} />
        Section break
      </button>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="sr-only"
        aria-label="Insert image"
        onChange={(v) => {
          const file = v.target.files?.[0];
          if (file) void image(file);
          v.target.value = '';
        }}
      />
      {dialog && (
        <WriterDialog
          title={
            dialog === 'Note'
              ? 'Insert footnote'
              : dialog === 'Symbol'
                ? 'Insert symbol or text'
                : 'Insert link'
          }
          close={() => setDialog('')}
        >
          <label>
            {dialog === 'Link' ? 'Link URL' : dialog === 'Note' ? 'Note text' : 'Symbol or text'}
            <input autoFocus value={text} onChange={(v) => setText(v.target.value)} />
          </label>
          <button disabled={!text} onClick={insert}>
            Insert
          </button>
        </WriterDialog>
      )}
    </>
  );
}
