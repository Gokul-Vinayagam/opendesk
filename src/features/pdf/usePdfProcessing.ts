import type { Studio } from './useStudio';
import { studioBytes } from './studioClient';
import { safeText } from './studioTypes';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { documentUrl } from '../../lib/documentUrl';
import { overwriteFile, putFile, type StoredFile } from '../../lib/storage';
import { runPdfOperation } from './workerClient';
import type { PageRef, SplitMode } from './operations';
export type PdfAction = 'save' | 'copy' | 'download' | 'merge' | 'split';
const baseName = (name: string) =>
  name.replace(/(?:-edited)+\.pdf$/i, '.pdf').replace(/\.pdf$/i, '');
const asBlob = (buffer: ArrayBuffer) => new Blob([buffer], { type: 'application/pdf' });
function download(buffer: ArrayBuffer, name: string) {
  const url = URL.createObjectURL(asBlob(buffer));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
export function usePdfProcessing({
  file,
  studio,
  pages,
  encrypted,
  onFile,
  onSaved,
  onCopyNavigation,
}: {
  file: StoredFile | undefined;
  studio: Studio;
  pages: PageRef[];
  encrypted: boolean;
  onFile: (file: StoredFile) => void;
  onSaved: () => void;
  onCopyNavigation: () => void;
}) {
  const navigate = useNavigate();
  const abort = useRef<AbortController>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const process = async (action: PdfAction, payload?: File[] | SplitMode): Promise<boolean> => {
    if (!file || busy || studio.sanitizing || studio.progress) return false;
    if (
      studio.marks.some(
        (m) => !safeText(m.text) || (['text', 'note', 'stamp'].includes(m.kind) && !m.text.trim()),
      )
    ) {
      setError('Fill in the text or delete empty marks. Use Latin characters for PDF text.');
      return false;
    }
    if (action === 'download' && encrypted) {
      download(await file.blob.arrayBuffer(), file.name);
      return true;
    }
    if (encrypted) {
      setError(
        'This password-protected PDF can be viewed, but direct editing is locked. Choose Security to save an unlocked copy. The original is unchanged.',
      );
      return false;
    }
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true);
    setError('');
    try {
      const [base] = await runPdfOperation(
        await file.blob.arrayBuffer(),
        { kind: 'arrange', pages },
        controller.signal,
      );
      const marks = studio.marks.map((mark) => ({
        ...mark,
        page: pages.findIndex((p) => p.index === mark.page),
      }));
      const arranged = studio.pending
        ? await studioBytes(
            { kind: 'edit', input: base, marks, values: studio.values },
            controller.signal,
          )
        : base;
      if (action === 'merge' && Array.isArray(payload)) {
        const extras = await Promise.all(payload.map((item) => item.arrayBuffer()));
        const [merged] = await runPdfOperation(
          arranged.slice(0),
          { kind: 'merge', extras },
          controller.signal,
        );
        onFile({ ...file, blob: asBlob(merged), size: merged.byteLength });
      } else if (action === 'split' && payload && !Array.isArray(payload)) {
        const outputs = await runPdfOperation(
          arranged.slice(0),
          { kind: 'split', mode: payload },
          controller.signal,
        );
        outputs.forEach((output, index) =>
          download(output, `${baseName(file.name)}-part-${index + 1}.pdf`),
        );
      } else if (action === 'save') {
        const updated = {
          ...file,
          blob: asBlob(arranged),
          size: arranged.byteLength,
          updatedAt: Date.now(),
        };
        await overwriteFile(updated, file);
        onFile(updated);
        onSaved();
      } else if (action === 'copy') {
        const copy = {
          ...file,
          id: crypto.randomUUID(),
          name: `${baseName(file.name)}-edited.pdf`,
          blob: asBlob(arranged),
          size: arranged.byteLength,
          updatedAt: Date.now(),
        };
        await putFile(copy);
        onSaved();
        onCopyNavigation();
        navigate(documentUrl('pdf', copy.id));
      } else if (action === 'download') download(arranged, `${baseName(file.name)}-edited.pdf`);
      return true;
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : '';
      setError(
        /cancel/i.test(message)
          ? 'Operation cancelled.'
          : /range|pages|positive|choose|select|^This PDF contains|^Could not process/i.test(
                message,
              )
            ? message
            : 'Could not finish this PDF operation. The source file is unchanged. Check that each PDF is valid and unprotected.',
      );
      return false;
    } finally {
      abort.current = undefined;
      setBusy(false);
    }
  };
  return {
    process,
    busy,
    error,
    undoFailed: () =>
      setError('Cannot undo. The saved version may have changed. Reopen this PDF to check it.'),
    rejectEncrypted: () =>
      setError(
        'This password-protected PDF can be viewed, but direct editing is locked. Choose Security to save an unlocked copy. The original is unchanged.',
      ),
    cancel: () => abort.current?.abort(),
  };
}
