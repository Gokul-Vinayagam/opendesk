import { useEffect, useRef, useState } from 'react';
import { getFile, putFile, ChangedProject, type StoredFile } from '../../lib/storage';
import { projectType, type OcrProject } from './types';
export function useOcrProject(id: string | null) {
  const [project, setProject] = useState<OcrProject>();
  const [status, setStatus] = useState('Opening…');
  const [error, setError] = useState('');
  const current = useRef<OcrProject>();
  const queue = useRef(Promise.resolve());
  const original = useRef<{ file?: StoredFile }>({});
  const [forked, fork] = useState(false);
  const sequence = useRef(0);
  useEffect(() => {
    if (id && current.current?.id === id) return;
    let active = true;
    const load = async () => {
      current.current = undefined;
      setProject(undefined);
      fork(false);
      const branch: { file?: StoredFile } = {};
      let value: OcrProject;
      if (id) {
        const file = await getFile(id);
        if (!file || file.type !== projectType)
          throw new Error('OCR project not found on this device.');
        branch.file = file;
        value = JSON.parse(await file.blob.text()) as OcrProject;
        if (
          value.version !== 1 ||
          value.id !== id ||
          !Array.isArray(value.pages) ||
          !Array.isArray(value.languages)
        )
          throw new Error('This OCR project is damaged or uses an unsupported version.');
      } else
        value = {
          version: 1,
          id: crypto.randomUUID(),
          name: 'Untitled scan',
          languages: ['eng'],
          pages: [],
        };
      if (active) {
        original.current = branch;
        current.current = value;
        setProject(value);
        setStatus(id ? 'Saved' : 'Ready');
      }
    };
    void load().catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Could not open this project.');
    });
    return () => {
      active = false;
    };
  }, [id]);
  const update = (change: (value: OcrProject) => OcrProject): Promise<void> => {
    if (!current.current) return Promise.resolve();
    const next = change(current.current);
    current.current = next;
    setProject(next);
    setStatus('Saving…');
    const branch = original.current;
    const revision = ++sequence.current;
    queue.current = queue.current
      .catch(() => {})
      .then(async () => {
        const previous = branch.file;
        const write = async (doc: OcrProject, expected?: StoredFile) => {
          const blob = new Blob([JSON.stringify(doc)], { type: projectType });
          const file = {
            revision: crypto.randomUUID(),
            id: doc.id,
            name: doc.name + '.ocr',
            blob,
            size: blob.size,
            type: projectType,
            updatedAt: Date.now(),
            starred: expected?.starred ?? false,
          };
          await putFile(file, expected);
          branch.file = file;
        };
        try {
          await write({ ...next, id: previous?.id ?? next.id }, previous);
        } catch (e) {
          if (!(e instanceof ChangedProject)) throw e;
          const id = crypto.randomUUID();
          const name = next.name + ' (conflict copy)';
          await write({ ...next, id, name });
          if (current.current && original.current === branch) {
            current.current = {
              ...current.current,
              id,
              name: current.current.name === next.name ? name : current.current.name,
            };
            setProject(current.current);
            fork(true);
          }
        }
        if (original.current === branch && revision === sequence.current) {
          setStatus('Saved');
          setError('');
        }
      });
    void queue.current.catch(() => {
      if (original.current !== branch || revision !== sequence.current) return;
      setStatus('Save failed');
      setError(
        'Local save failed. Free browser storage and choose Retry save. Keep this tab open to preserve your changes.',
      );
    });
    return queue.current;
  };
  return { project, current, update, status, error, forked, retry: () => update((value) => value) };
}
