import { useEffect, useRef, useState } from 'react';
import { getSetting, putSetting, putFile, downloadFile, type StoredFile } from '../../lib/storage';
import { convert } from './engine';
import { detect, targets } from './matrix';
import { defaults, type Options, type Job, type History, type Format } from './types';
import { workerRequest } from './worker';
export function useConverter() {
  const [jobs, setJobs] = useState<Job[]>([]),
    [options, setOptions] = useState<Options>(defaults),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [history, setHistory] = useState<History[]>([]);
  const controller = useRef<AbortController>();
  const active = useRef(false);
  useEffect(() => {
    void getSetting('converter-history').then((raw) => {
      if (raw)
        try {
          setHistory(JSON.parse(raw) as History[]);
        } catch {
          /* Ignore damaged history. */
        }
    });
    return () => controller.current?.abort();
  }, []);
  const add = (files: File[]) => {
    setError('');
    setJobs((old) => [
      ...old,
      ...files.slice(0, 50 - old.length).map((file) => {
        const source = detect(file.name);
        return {
          id: crypto.randomUUID(),
          file,
          source,
          target: targets(source)[0],
          status: 'queued' as const,
          progress: '',
        };
      }),
    ]);
    if (files.length + jobs.length > 50)
      setError('The queue holds up to 50 files. Convert these before adding more.');
  };
  const update = (id: string, change: Partial<Job>) =>
    setJobs((rows) => rows.map((j) => (j.id === id ? { ...j, ...change } : j)));
  const run = async (onlyId?: string) => {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setError('');
    const abort = new AbortController();
    controller.current = abort;
    let records = history;
    try {
      for (const [index, job] of jobs.entries()) {
        if (job.status === 'done' || (onlyId && job.id !== onlyId)) continue;
        if (abort.signal.aborted) break;
        update(job.id, { status: 'working', progress: 'Starting…', error: undefined });
        try {
          const result = await convert(
            job.file,
            job.source,
            job.target,
            options,
            index + 1,
            abort.signal,
            (progress) => update(job.id, { progress }),
          );
          abort.signal.throwIfAborted();
          update(job.id, { progress: 'Saving validated copies locally…' });
          const ids: string[] = [];
          for (const output of result.outputs) {
            const file: StoredFile = {
              id: crypto.randomUUID(),
              name: output.name,
              type: output.blob.type,
              size: output.blob.size,
              blob: output.blob,
              updatedAt: Date.now(),
              starred: false,
            };
            await putFile(file);
            ids.push(file.id);
          }
          const item: History = {
            id: job.id,
            name: job.file.name,
            source: job.source,
            target: job.target,
            time: Date.now(),
            size: result.outputs.reduce((n, o) => n + o.blob.size, 0),
            files: ids,
          };
          records = [item, ...records].slice(0, 50);
          await putSetting('converter-history', JSON.stringify(records));
          setHistory(records);
          update(job.id, { status: 'done', progress: 'Validated and saved', result });
        } catch (e) {
          update(job.id, {
            status: abort.signal.aborted ? 'cancelled' : 'failed',
            progress: '',
            error: abort.signal.aborted
              ? 'Cancelled. Original unchanged. Retry when ready.'
              : e instanceof Error
                ? e.message
                : 'Conversion failed. Original unchanged.',
          });
          if (abort.signal.aborted) break;
        }
      }
    } finally {
      active.current = false;
      setBusy(false);
    }
  };
  const bulk = async () => {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    const abort = new AbortController();
    controller.current = abort;
    try {
      const files = [];
      let total = 0;
      for (const [i, job] of jobs.entries())
        if (job.status === 'done')
          for (const output of job.result?.outputs ?? []) {
            total += output.blob.size;
            if (total > 120_000_000)
              throw new Error('Bulk download exceeds 120 MB. Download results individually.');
            files.push({
              name: String(i + 1).padStart(2, '0') + '-' + output.name,
              data: new Uint8Array(await output.blob.arrayBuffer()),
            });
          }
      const bytes = await workerRequest<Uint8Array>(
        () => new Worker(new URL('./archive.worker.ts', import.meta.url), { type: 'module' }),
        { mode: 'pack', files },
        abort.signal,
        () => {},
      );
      const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/zip' });
      downloadFile({
        id: 'download',
        name: 'opendesk-conversions.zip',
        blob,
        size: blob.size,
        type: blob.type,
        starred: false,
        updatedAt: Date.now(),
      });
    } catch (e) {
      setError(
        abort.signal.aborted
          ? 'Download cancelled.'
          : e instanceof Error
            ? e.message
            : 'Could not package the results.',
      );
    } finally {
      active.current = false;
      setBusy(false);
    }
  };
  return {
    jobs,
    options,
    setOptions,
    busy,
    error,
    history,
    add,
    run,
    bulk,
    cancel: () => controller.current?.abort(),
    update,
    remove: (id: string) => setJobs((rows) => rows.filter((j) => j.id !== id)),
    clear: () => setJobs([]),
    setTarget: (id: string, target: Format) =>
      update(id, { target, status: 'queued', result: undefined, error: undefined }),
  };
}
