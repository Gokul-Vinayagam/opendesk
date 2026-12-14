import { useEffect, useRef, useState } from 'react';
import type { Worker } from 'tesseract.js';
import { deleteAsset } from './assets';
import { importSource } from './import';
import { ocrError, openEngine, recognizePage, type Progress } from './engine';
import { exportProject, type ExportFormat } from './export';
import type { OcrProject } from './types';
export function useOcrJobs(
  project: OcrProject | undefined,
  update: (change: (value: OcrProject) => OcrProject) => Promise<void>,
) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<Progress>({ stage: '', fraction: 0 });
  const [message, setMessage] = useState('');
  const controller = useRef<AbortController>();
  useEffect(() => () => controller.current?.abort(), []);
  const run = async (work: (signal: AbortSignal) => Promise<void>) => {
    if (controller.current) return;
    const task = new AbortController();
    controller.current = task;
    setBusy(true);
    setMessage('');
    setProgress({ stage: 'Preparing', fraction: 0 });
    try {
      await work(task.signal);
    } catch (error) {
      setMessage(
        task.signal.aborted
          ? ocrError(error, true)
          : error instanceof Error &&
              /safety limit|Recognize every selected|Offline worker|No recognized text|Export downloaded|Language model/.test(
                error.message,
              )
            ? error.message
            : ocrError(error),
      );
    } finally {
      controller.current = undefined;
      setBusy(false);
    }
  };
  const add = (files: File[]) =>
    run(async (signal) => {
      let failures = 0;
      for (const [index, file] of files.entries()) {
        signal.throwIfAborted();
        setProgress({ stage: 'Importing ' + file.name, fraction: index / files.length });
        try {
          const pages = await importSource(file, file.name, signal);
          await update((p) => ({ ...p, pages: [...p.pages, ...pages] }));
        } catch (error) {
          if (signal.aborted) throw error;
          failures++;
          setMessage(error instanceof Error ? error.message : 'Could not import a file.');
        }
      }
      if (!failures)
        setMessage('Imported locally. Select languages and recognize the selected pages.');
    });
  const recognize = () =>
    run(async (signal) => {
      if (!project) return;
      const selected = project.pages.filter((p) => p.selected);
      let worker: Worker | undefined;
      let detector: Worker | undefined;
      try {
        worker = await openEngine(project.languages, signal, setProgress);
        if (selected.some((p) => p.settings.orientation))
          detector = await openEngine(project.languages, signal, setProgress, true);
        let failures = 0;
        for (const [index, page] of selected.entries()) {
          signal.throwIfAborted();
          setProgress({
            stage: `Recognizing page ${index + 1} of ${selected.length}`,
            fraction: index / selected.length,
          });
          try {
            const result = await recognizePage(page, worker, signal, detector);
            await update((p) => ({
              ...p,
              pages: p.pages.map((item) => (item.id === page.id ? result : item)),
            }));
            if (page.image && page.image !== result.image) await deleteAsset(page.image);
          } catch (error) {
            if (signal.aborted) throw error;
            failures++;
            await update((p) => ({
              ...p,
              pages: p.pages.map((item) =>
                item.id === page.id ? { ...item, error: ocrError(error) } : item,
              ),
            }));
          }
        }
        setMessage(
          failures
            ? `${failures} page(s) need attention. Completed results are saved.`
            : 'Recognition complete. Review low-confidence text before exporting.',
        );
      } finally {
        await worker?.terminate();
        await detector?.terminate();
      }
    });
  const prepareOffline = () =>
    run(async (signal) => {
      if (!project) return;
      if (!navigator.serviceWorker?.controller)
        throw new Error('Offline worker is not ready. Reload and try again.');
      const worker = await openEngine(project.languages, signal, setProgress);
      await worker.terminate();
      const detector = await openEngine(project.languages, signal, setProgress, true);
      await detector.terminate();
      // Load export and preprocessing modules while connected as well.
      const warm = new Worker(new URL('./export.worker.ts', import.meta.url), { type: 'module' });
      warm.terminate();
      setMessage(
        'Selected language models are available locally. Offline recognition is ready on this browser; browser storage must be retained.',
      );
    });
  const exportResult = (format: ExportFormat) =>
    run(async (signal) => {
      if (!project) return;
      await exportProject(project, format, signal, (fraction) =>
        setProgress({ stage: 'Building export', fraction }),
      );
      setMessage(
        'Export saved as a new file in All files and downloaded. Original sources are unchanged.',
      );
    });
  return {
    busy,
    progress,
    message,
    add,
    recognize,
    prepareOffline,
    exportResult,
    cancel: () => controller.current?.abort(),
  };
}
