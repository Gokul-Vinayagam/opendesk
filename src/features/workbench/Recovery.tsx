import { useWords } from '../../lib/locale';
import Interrupted from '../projects/Interrupted';
import Backup from './Backup';
import { useEffect, useState } from 'react';
import { snapshots, restore, retrieve, forget, type Snapshot } from '../../lib/recovery';
import { downloadFile } from '../../lib/storage';
export default function Recovery() {
  const t = useWords();
  const [items, set] = useState<Snapshot[]>([]),
    [msg, say] = useState('Loading…'),
    [busy, lock] = useState(false);
  useEffect(() => {
    void snapshots()
      .then((s) => {
        set(s);
        say('');
      })
      .catch(() => say('Cannot load local history.'));
  }, []);
  async function run(fn: () => Promise<void>, message: string) {
    lock(true);
    try {
      await fn();
      set(await snapshots());
      say(message);
    } catch (e) {
      say(e instanceof Error ? e.message : 'Check storage space.');
    } finally {
      lock(false);
    }
  }
  return (
    <>
      <p>
        On this device only. Deleted files stay here until removed. Regular saves keep up to three
        previous nonempty versions per file, at most once per minute, up to 8 MB each when space
        permits. PDF Studio has separate undo. Download important copies before clearing site data.
      </p>
      <Backup />
      <Interrupted />
      <p role="status">{msg}</p>
      {[true, false].map((bin) => (
        <div key={String(bin)}>
          <h3>{t(bin ? 'Recycle bin' : 'Previous versions')}</h3>
          {!items.some((x) => x.bin === bin) && <p>{t('Empty')}</p>}
          {items
            .filter((x) => x.bin === bin)
            .map((x) => (
              <div className="item" key={x.key}>
                <strong>{x.name}</strong> · {new Date(x.at).toLocaleString()} ·{' '}
                {x.size.toLocaleString()} bytes
                <div className="actions">
                  <button
                    className="main"
                    disabled={busy}
                    onClick={() => {
                      if (
                        bin ||
                        confirm(
                          'Close other editors before restoring. Replace the current version and keep it in history?',
                        )
                      )
                        void run(() => restore(x.key), 'Restored to All files.');
                    }}
                  >
                    {t('Restore')}
                  </button>
                  <button
                    disabled={busy}
                    onClick={() =>
                      void run(
                        async () => downloadFile(await retrieve(x.key)),
                        'Download requested.',
                      )
                    }
                  >
                    {t('Download')}
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => {
                      if (
                        confirm(
                          bin
                            ? 'Permanently delete this file and all its versions?'
                            : 'Delete this version permanently?',
                        )
                      )
                        void run(() => forget(x.key), 'Deleted.');
                    }}
                  >
                    {t('Delete permanently')}
                  </button>
                </div>
              </div>
            ))}
        </div>
      ))}
    </>
  );
}
