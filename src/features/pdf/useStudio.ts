import { useMarks } from './desk/useMarks';
import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { putFile, type StoredFile } from '../../lib/storage';
import { studioTask, studioBytes } from './studioClient';
import { rebuild, type Quality } from './raster';
import {
  newMark,
  type Mark,
  type MarkKind,
  type FormField,
  type FormValue,
  type SecurityOptions,
  type Replacement,
} from './studioTypes';

import { useReader, type Navigation } from './desk/reader';
export type CopyMode = Quality | 'replace' | 'protect' | 'unlock' | 'lossless';
export function useStudio(
  file: StoredFile,
  pdf: PDFDocumentProxy | undefined,
  locked: boolean,
  password: string,
  pageDirty: boolean,
  nav: Navigation,
) {
  const reader = useReader(nav);
  const { marks, setMarks, clear, history, canUndo, canRedo } = useMarks();
  const [active, select] = useState('');
  const [fields, setFields] = useState<FormField[]>();
  const [values, setValues] = useState<FormValue[]>([]);
  const [panel, show] = useState('');
  const [progress, status] = useState('');
  const [message, report] = useState('');
  const [output, setOutput] = useState<StoredFile>();
  const abort = useRef<AbortController>();
  useEffect(() => () => abort.current?.abort(), []);
  const selected = marks.find((m) => m.id === active);
  const sanitizing = marks.some((m) => m.kind === 'redact');
  const pending = marks.length > 0 || values.length > 0;
  function reset() {
    clear();
    setFields(undefined);
    setValues([]);
    select('');
    show('');
    report('');
    setOutput(undefined);
  }
  function add(kind: MarkKind, page: number, init: Partial<Mark> = {}) {
    if (locked || progress) return;
    reader.hideMarks(false);
    reader.setPan(false);
    if (
      (kind === 'redact' &&
        (pageDirty || values.length || marks.some((m) => m.kind !== 'redact'))) ||
      (kind !== 'redact' && sanitizing)
    ) {
      report('Finish the current edits before switching between redaction and other tools.');
      return;
    }
    setOutput(undefined);
    const offset = (marks.filter((m) => m.page === page).length % 6) * 0.11;
    const mark = { ...newMark(kind, page), y: 0.2 + offset, ...init };
    setMarks((prev) => [...prev, mark]);
    select(mark.id);
    report('');
    show(kind === 'redact' ? 'Redact' : 'Markup');
  }
  function change(id: string, patch: Partial<Mark>) {
    setMarks((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  }
  function remove(id: string) {
    setMarks((prev) => prev.filter((m) => m.id !== id));
    select('');
  }
  async function run(action: (signal: AbortSignal) => Promise<void>) {
    if (abort.current) return;
    const controller = new AbortController();
    abort.current = controller;
    report('');
    status('Processing locally…');
    setOutput(undefined);
    try {
      await action(controller.signal);
    } catch (e) {
      report(
        controller.signal.aborted
          ? 'Operation cancelled.'
          : e instanceof Error &&
              /^(PDF: |Could not|Page exceeds|The image|Invalid redaction|Choose valid)/.test(
                e.message,
              )
            ? e.message
            : 'Export failed. Your original is unchanged. Try a smaller or standard PDF.',
      );
    } finally {
      abort.current = undefined;
      status('');
    }
  }
  function inspect() {
    if (fields || locked) return;
    void run(async (signal) => {
      const result = await studioTask(
        { kind: 'fields', input: await file.blob.arrayBuffer() },
        signal,
      );
      if (Array.isArray(result)) setFields(result);
    });
  }
  function copy(mode: CopyMode, options?: SecurityOptions, change?: Replacement) {
    if (
      !pdf ||
      pageDirty ||
      (mode === 'sanitize' ? !sanitizing : pending) ||
      locked !== (mode === 'unlock')
    )
      return;
    void run(async (signal) => {
      let data: ArrayBuffer;
      if (mode === 'replace' && change)
        data = await studioBytes(
          { kind: 'replace', input: await file.blob.arrayBuffer(), change },
          signal,
        );
      else if (mode === 'protect' && options)
        data = await studioBytes(
          { kind: 'encrypt', input: await file.blob.arrayBuffer(), options },
          signal,
        );
      else if (mode === 'unlock')
        data = await studioBytes(
          { kind: 'decrypt', input: await file.blob.arrayBuffer(), password },
          signal,
        );
      else if (mode === 'lossless')
        data = await studioBytes(
          { kind: 'optimize', input: await file.blob.arrayBuffer() },
          signal,
        );
      else if (mode === 'small' || mode === 'balanced' || mode === 'sanitize')
        data = await rebuild(pdf, mode, marks, signal, status);
      else throw Error('Invalid option.');
      signal.throwIfAborted();
      const suffix =
        mode === 'replace'
          ? 'replaced'
          : mode === 'protect'
            ? 'protected'
            : mode === 'unlock'
              ? 'unlocked'
              : mode === 'sanitize'
                ? 'sanitized'
                : 'compressed';
      const result = {
        ...file,
        id: crypto.randomUUID(),
        name: file.name.replace(/\.pdf$/i, '') + '-' + suffix + '.pdf',
        blob: new Blob([data], { type: 'application/pdf' }),
        size: data.byteLength,
        updatedAt: Date.now(),
      };
      await putFile(result);
      if (mode === 'sanitize') {
        clear();
        select('');
        show('');
      }
      setOutput(result);
    });
  }
  function produce(
    label: string,
    create: (signal: AbortSignal, progress: (s: string) => void) => Promise<ArrayBuffer>,
  ) {
    if (locked || pending || pageDirty) {
      report('Save edits or open an unlocked copy first.');
      return;
    }
    void run(async (signal) => {
      const data = await create(signal, status);
      signal.throwIfAborted();
      const result = {
        ...file,
        id: crypto.randomUUID(),
        name: file.name.replace(/\.pdf$/i, '') + '-' + label + '.pdf',
        starred: false,
        blob: new Blob([data], { type: 'application/pdf' }),
        size: data.byteLength,
        updatedAt: Date.now(),
      };
      await putFile(result);
      setOutput(result);
    });
  }
  return {
    reader,
    history,
    canUndo,
    canRedo,
    produce,
    run,
    status,
    blob: file.blob,
    setMarks,
    pdf,
    fileId: file.id,
    fileName: file.name,
    marks,
    active,
    selected,
    select,
    add,
    remove,
    change,
    fields,
    values,
    setValues,
    panel,
    show,
    progress,
    cancel: () => abort.current?.abort(),
    message,
    report,
    output,
    reset,
    inspect,
    copy,
    sanitizing,
    pending,
    locked,
    pageDirty,
  };
}
export type Studio = ReturnType<typeof useStudio>;
