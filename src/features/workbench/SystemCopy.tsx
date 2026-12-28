import { useEffect, useState } from 'react';
import { getFile } from '../../lib/storage';
const picker = (
  window as Window & {
    showSaveFilePicker?: (options: { suggestedName: string }) => Promise<FileSystemFileHandle>;
  }
).showSaveFilePicker;
export default function SystemCopy({ id }: { id: string }) {
  const [file, set] = useState<File>(),
    [message, say] = useState(''),
    [busy, lock] = useState(false);
  useEffect(() => {
    let active = true;
    if ('showSaveFilePicker' in window || 'canShare' in navigator)
      void getFile(id)
        .then((f) => {
          if (active && f) set(new File([f.blob], f.name, { type: f.type }));
        })
        .catch(() => say('Could not load file.'));
    return () => {
      active = false;
    };
  }, [id]);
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
      const target = await handle.createWritable();
      try {
        await target.write(file);
        await target.close();
      } catch (e) {
        await target.abort().catch(() => {});
        throw e;
      }
      const result = await handle.getFile();
      if (result.size !== file.size) throw Error('Size mismatch. Check the saved file.');
      say('Saved ' + result.name + ' on this device.');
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
      <small>Uses the version loaded when selected. Select again after editing.</small>
      <p role="status">{message}</p>
    </div>
  );
}
