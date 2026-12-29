import RememberDevice from './RememberDevice';
import LinkedFile from './LinkedFile';
import type { Binding } from './deviceUpdate';
import { digest, limit } from './snapshot';
import { useEffect, useState } from 'react';
import { getFile } from '../../lib/storage';
const picker = (
  window as Window & {
    showSaveFilePicker?: (options: { suggestedName: string }) => Promise<FileSystemFileHandle>;
  }
).showSaveFilePicker;
export default function SystemCopy({ id }: { id: string }) {
  const [binding, bind] = useState<Binding>();
  const [revision, reload] = useState(0);
  const [file, set] = useState<File>(),
    [message, say] = useState(''),
    [busy, lock] = useState(false);
  useEffect(() => {
    let active = true;
    if ('showSaveFilePicker' in window || 'canShare' in navigator)
      void getFile(id)
        .then((f) => {
          if (active) set(f ? new File([f.blob], f.name, { type: f.type }) : undefined);
        })
        .catch(() => say('Could not load file.'));
    return () => {
      active = false;
    };
  }, [id, revision]);
  const share = file && navigator.canShare?.({ files: [file] });
  async function run(send: boolean) {
    if (!file) return;
    lock(true);
    say('');
    try {
      if (send) {
        await navigator.share({ files: [file], title: file.name });
        say('Sent to the system share sheet.');
        return;
      }
      if (!picker) return;
      const handle = await picker.call(window, {
        suggestedName: file.name.replace(/[\\/:*?"<>|]/g, '_'),
      });
      const latest = await getFile(id);
      if (!latest) throw Error('Removed');
      bind(undefined);
      const target = await handle.createWritable();
      try {
        await target.write(latest.blob);
        await target.close();
      } catch (e) {
        await target.abort().catch(() => {});
        throw e;
      }
      const result = await handle.getFile();
      if (result.size !== latest.blob.size) throw Error('Size mismatch.');
      for (let i = 0; i < result.size; i += 1048576) {
        const [a, b] = await Promise.all(
          [result, latest.blob].map(
            async (blob) => new Uint8Array(await blob.slice(i, i + 1048576).arrayBuffer()),
          ),
        );
        if (a.some((v, j) => b[j] !== v)) throw Error('Verification failed.');
      }

      if (latest.blob.size <= limit) bind({ id, handle, base: await digest(latest.blob) });
      say('Saved and verified ' + result.name + ' on this device.');
    } catch (e) {
      say(
        e instanceof DOMException && e.name === 'AbortError'
          ? 'Cancelled.'
          : 'Cannot save or share. Check file permissions.',
      );
    } finally {
      lock(false);
    }
  }
  if (!file || (!picker && !share)) return null;
  return (
    <div className="actions">
      {picker && (
        <button disabled={busy} onClick={() => void run(false)}>
          Save as on device
        </button>
      )}
      {share && (
        <button disabled={busy} onClick={() => void run(true)}>
          Share via device
        </button>
      )}
      {share && (
        <>
          <button disabled={busy} onClick={() => reload((v) => v + 1)}>
            Reload version for sharing
          </button>
          <small>Reload after editing before sharing.</small>
        </>
      )}
      <p role="status">{message}</p>
      {picker && <RememberDevice id={id} binding={binding} bind={bind} />}
      {binding && <LinkedFile key={binding.id} binding={binding} bind={bind} />}
    </div>
  );
}
