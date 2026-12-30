import { useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/core';
import { newWriter, type WriterDocument } from './model';
import { deliver, exportDocx, htmlExport, textExport, type WriterFormat } from './export';
import { renderCancelable, renderPreview, type PrintPages } from './pdfExport';
import { exportHtml } from './exportHtml';
import { getSetting, putSetting } from '../../lib/storage';
export function useWriterExports(
  doc: WriterDocument | undefined,
  editor: Editor | null,
  flush: () => Promise<void>,
) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [preview, setPreview] = useState<PrintPages>();
  const controller = useRef<AbortController>();
  useEffect(() => () => controller.current?.abort(), []);
  const run = async (format: WriterFormat | 'print', spread = false) => {
    if (!doc || !editor || busy) return;
    const job = new AbortController();
    controller.current = job;
    setBusy('Preparing ' + format + '…');
    setError('');
    try {
      const html = exportHtml(editor);
      let blob: Blob;
      if (format === 'print') {
        const preview = await renderPreview(doc, html, job.signal, setBusy);
        job.signal.throwIfAborted();
        setPreview({ ...preview, spread });
        return;
      }
      if (format === 'pdf') blob = (await renderCancelable(doc, html, job.signal, setBusy)).blob;
      else if (format === 'docx') blob = await exportDocx(doc, job.signal);
      else if (format === 'md' || format === 'odt' || format === 'rtf') {
        const { documentOutput } = await import('../converter/documents');
        blob = await documentOutput(doc.body, format, doc.name, job.signal, setBusy, doc.setup);
      } else blob = format === 'html' ? htmlExport(doc, html) : textExport(doc);
      job.signal.throwIfAborted();
      await deliver(doc, format, blob);
      setNotice('Exported ' + format.toUpperCase() + ' copy. Original document unchanged.');
    } catch (e) {
      setError(
        job.signal.aborted
          ? 'Export cancelled. Your document is unchanged.'
          : e instanceof Error
            ? e.message
            : 'Export failed. Your document is unchanged.',
      );
    } finally {
      setBusy('');
    }
  };
  const copy = async () => {
    if (!doc) return;
    try {
      await flush();
      const next = await newWriter(
        doc.name.replace(/ copy(?: \d+)?$/, '') + ' copy',
        doc.body,
        doc.setup,
      );
      if (doc.attachments?.length) {
        const { saveWriter } = await import('./model');
        await saveWriter({ ...next, attachments: doc.attachments });
      }
      setNotice('Saved a separate copy.');
      return next.id;
    } catch {
      setError('Could not save a copy. Check local storage.');
    }
  };
  const template = async () => {
    if (!doc || busy) return;
    setBusy('Saving template…');
    try {
      const raw = await getSetting('writer-templates');
      const items = raw
        ? (JSON.parse(raw) as { name: string; body: WriterDocument['body'] }[])
        : [];
      await putSetting(
        'writer-templates',
        JSON.stringify([
          ...items.filter((t) => t.name !== doc.name),
          { name: doc.name, body: doc.body },
        ]),
      );
      setNotice('Saved to your custom templates.');
    } catch {
      setError('Could not save the template.');
    } finally {
      setBusy('');
    }
  };
  return {
    busy,
    error,
    setError,
    notice,
    preview,
    setPreview,
    run,
    copy,
    template,
    cancel: () => controller.current?.abort(),
  };
}
