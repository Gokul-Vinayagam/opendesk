import { useEffect, useState } from 'react';
import { useWords } from '../../lib/locale';
import { folderFiles, changedNames, type Folder } from './folderFiles';
export default function FolderChanges({
  folder,
  files,
  load,
  busy,
}: {
  folder: Folder;
  files: File[];
  load: (files: File[]) => void;
  busy: boolean;
}) {
  const t = useWords(),
    [enabled, watch] = useState(false),
    [msg, say] = useState('');
  useEffect(() => {
    if (!enabled || busy) return;
    let stopped = false,
      timer = 0;
    async function check() {
      if (stopped) return;
      if (!document.hidden) {
        try {
          const fresh = await folderFiles(folder);
          if (stopped) return;
          const names = changedNames(files, fresh);
          if (names.length) {
            load(fresh);
            say(
              names.length +
                ' folder changes. Review the updated list before importing. ' +
                names.slice(0, 3).join(', '),
            );
            return;
          }
        } catch {
          if (!stopped) {
            watch(false);
            say('Monitoring stopped. Reconnect the folder to try again.');
          }
          return;
        }
      }
      timer = window.setTimeout(check, 15000);
    }
    void check();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [enabled, busy, files, folder, load]);
  return (
    <div style={{ overflowWrap: 'anywhere' }}>
      <label>
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => {
            watch(e.target.checked);
            say('');
          }}
        />
        {t('Watch folder changes')}
      </label>
      {enabled && (
        <p>
          Checks names, sizes and modification times every 15 seconds while visible. Refreshes the
          list only. Choose which files to import.
        </p>
      )}
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}
