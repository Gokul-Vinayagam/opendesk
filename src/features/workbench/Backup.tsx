import { useState } from 'react';
import { createTextFile, downloadFile } from '../../lib/storage';
import { exportLibrary, unpackLibrary, restoreLibrary } from '../../lib/backup';
export default function Backup() {
  const [busy, lock] = useState(false),
    [msg, say] = useState('');
  async function run(file?: File) {
    lock(true);
    say('Checking files…');
    try {
      if (file) {
        const files = await unpackLibrary(file);
        if (
          !confirm(
            'Restore missing files from this backup of ' +
              files.length +
              ' entries? Existing and recycled file IDs will be skipped.',
          )
        ) {
          say('Cancelled.');
          return;
        }
        const n = await restoreLibrary(files);
        say(
          n +
            ' entries restored. ' +
            (files.length - n) +
            ' already present or in the recycle bin.',
        );
      } else {
        const blob = await exportLibrary();
        downloadFile({
          ...createTextFile('OpenDesk-' + new Date().toISOString().slice(0, 10) + '.odbackup'),
          type: blob.type,
          blob,
          size: blob.size,
        });
        say('Download requested. Keep the backup in a safe place.');
      }
    } catch (e) {
      say(e instanceof Error ? e.message : 'Unable to complete the backup.');
    } finally {
      lock(false);
    }
  }
  return (
    <details>
      <summary>Portable library backup</summary>
      <p>
        Export all active files, including linked project files, names and stars. Up to 1,000 files
        including OCR assets and 128 MiB. Settings, draft rooms, collections, version history and
        deleted files stay here. The backup is unencrypted. Restore only backups you trust.
      </p>
      <button disabled={busy} onClick={() => void run()}>
        Download library backup
      </button>
      <label>
        Restore library backup
        <input
          disabled={busy}
          type="file"
          accept=".odbackup"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void run(file);
          }}
        />
      </label>
      <p role="status">{msg}</p>
    </details>
  );
}
