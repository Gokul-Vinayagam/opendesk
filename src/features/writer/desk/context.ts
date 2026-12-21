import { createContext, useContext, useEffect, useState } from 'react';
import type { Editor } from '@tiptap/core';
import type { useWriter } from '../useWriter';
import type { useWriterExports } from '../useWriterExports';
import { getSetting, putSetting } from '../../../lib/storage';
import { readWriter, type WriterDocument } from '../model';
export type Mode =
  | 'Read mode'
  | 'Web layout'
  | 'Gridlines'
  | 'Table gridlines'
  | 'Show markers'
  | 'Eye protection'
  | 'Split window'
  | 'Hide markup';
export function useDesk(
  state: ReturnType<typeof useWriter>,
  editor: Editor | null,
  actions: ReturnType<typeof useWriterExports>,
  zoom: (n: number) => void,
) {
  const [panel, setPanel] = useState('');
  const [modes, setModes] = useState<Mode[]>([]);
  const [baseline, base] = useState<WriterDocument>();
  const [ready, load] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, report] = useState('');
  const [message, say] = useState('');
  const doc = state.value;
  const id = doc?.id;
  const { setError } = actions;
  useEffect(() => {
    if (!id) return;
    let alive = true;
    void getSetting('wd-base-' + id)
      .then((raw) => {
        if (alive && raw) base(readWriter(raw));
      })
      .catch(() => setError('Could not open the review checkpoint.'))
      .finally(() => {
        if (alive) load(true);
      });
    return () => {
      alive = false;
    };
  }, [id, setError]);
  const reading = modes.includes('Read mode');
  useEffect(() => {
    if (editor && !editor.isDestroyed) editor.setEditable(!reading, false);
  }, [editor, reading]);
  const open = (name: string) => {
    setPanel(name);
    report('');
    say('');
  };
  const close = () => open('');
  const toggle = (mode: Mode) =>
    setModes((prev) => (prev.includes(mode) ? prev.filter((m) => m !== mode) : [...prev, mode]));
  async function work(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    report('');
    say('');
    try {
      await fn();
    } catch (e) {
      report(
        e instanceof Error ? e.message : 'Operation failed. Check the file and available storage.',
      );
    } finally {
      setBusy(false);
    }
  }
  async function track(value?: WriterDocument) {
    if (!id) return;
    const raw = value ? JSON.stringify(value) : '';
    if (raw.length > 12000000) throw Error('Review checkpoints are limited to 12 MB.');
    await putSetting('wd-base-' + id, raw);
    base(value);
  }
  return {
    doc: doc!,
    e: editor!,
    actions,
    state,
    panel,
    open,
    close,
    reading,
    modes,
    toggle,
    zoom,
    work,
    busy,
    error,
    report,
    message,
    say,
    baseline,
    track,
    ready,
  };
}
export type Desk = ReturnType<typeof useDesk>;
export const WriterContext = createContext<Desk | null>(null);
export const useTools = () => useContext(WriterContext)!;
export const selected = (e: Editor) =>
  e.state.doc.textBetween(e.state.selection.from, e.state.selection.to, '\n');
export function insertText(e: Editor, text: string) {
  if (!text) return;
  const content = text
    .split(/\r?\n/)
    .flatMap((line, i) => [
      ...(i ? [{ type: 'hardBreak' }] : []),
      ...(line ? [{ type: 'text', text: line }] : []),
    ]);
  e.chain().focus().insertContent(content).run();
}
