import { useEffect, useState } from 'react';
import { projectType } from '../ocr/types';
import { getFile, listCards } from '../../lib/storage';
export default function Watch({
  id,
  list,
  save,
}: {
  id: string;
  list: { id: string; name: string }[];
  save: (name: string, data: Blob) => Promise<string>;
}) {
  const [passphrase, secret] = useState(''),
    [repeat, confirm] = useState('');
  const [portable, bundle] = useState(false),
    [extra, choose] = useState<string[]>([]);
  const invalid =
    portable && !!(passphrase || repeat) && (passphrase.length < 12 || repeat !== passphrase);
  const [auto, start] = useState(false),
    [status, say] = useState('');
  useEffect(() => {
    if (!auto || invalid) return;
    const last = new Map<string, string>();
    let stopped = false,
      timer = 0;
    async function tick() {
      try {
        const cards = await listCards();
        const ids = [id, ...extra],
          index = new Map(cards.map((c) => [c.id, c]));
        if (portable || ids.some((key) => index.get(key)?.type === projectType)) {
          const protectedCopy = portable && !!passphrase;
          const marker = JSON.stringify(ids.map((key) => index.get(key)));
          if (marker !== last.get('package')) {
            const { exportLibrary } = await import('../../lib/backup');
            if (stopped) return;
            const blob = await exportLibrary(false, ids);
            if (stopped) return;
            const data = protectedCopy
              ? await (await import('../../lib/protectedBackup')).protectBackup(blob, passphrase)
              : blob;
            if (stopped) return;
            await save(protectedCopy ? 'Protected-workspace.odbackup' : 'Workspace.odbackup', data);
            last.set('package', marker);
          }
          if (stopped) return;
          say(
            'Checked ' +
              ids.length +
              (protectedCopy
                ? ' files in one protected backup. Last check '
                : ' files in one portable backup. Last check ') +
              new Date().toLocaleTimeString(),
          );
          timer = window.setTimeout(() => void tick(), 15000);
          return;
        }
        for (const key of ids) {
          const card = index.get(key);
          if (stopped) return;
          if (!card) throw Error('Source removed.');
          const marker = JSON.stringify([card.revision, card.updatedAt, card.name, card.size]);
          if (last.get(key) !== marker) {
            const f = await getFile(key);
            if (stopped) return;
            if (!f) throw Error('Source removed.');
            say('Saving a verified copy…');
            const result = await save(f.name, f.blob);
            if (stopped) return;
            say(result);
            last.set(key, marker);
          }
        }
        if (extra.length)
          say('Checked ' + last.size + ' files. Last check ' + new Date().toLocaleTimeString());
        timer = window.setTimeout(() => void tick(), 15000);
      } catch (e) {
        if (!stopped) {
          start(false);
          say('Stopped. ' + (e instanceof Error ? e.message : 'Check folder permission.'));
        }
      }
    }
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [auto, id, save, extra, portable, passphrase, invalid]);
  return (
    <>
      {list.length > 0 && (
        <details>
          <summary>Include additional files ({extra.length}/9)</summary>
          {list.map((f) => (
            <label key={f.id}>
              <input
                type="checkbox"
                disabled={auto || (extra.length >= 9 && !extra.includes(f.id))}
                checked={extra.includes(f.id)}
                onChange={(e) =>
                  choose(e.target.checked ? [...extra, f.id] : extra.filter((v) => v !== f.id))
                }
              />
              {f.name}
            </label>
          ))}
        </details>
      )}
      <label>
        <input
          type="checkbox"
          disabled={auto}
          checked={portable}
          onChange={(e) => {
            bundle(e.target.checked);
            secret('');
            confirm('');
          }}
        />
        Save one portable backup per change
      </label>
      <p>OCR projects always use portable backups with their source images.</p>
      {portable && (
        <fieldset disabled={auto}>
          <label>
            Folder backup passphrase (optional)
            <input
              type="password"
              autoComplete="new-password"
              value={passphrase}
              onChange={(e) => secret(e.target.value)}
            />
          </label>
          <label>
            Repeat folder passphrase
            <input
              type="password"
              autoComplete="new-password"
              value={repeat}
              onChange={(e) => confirm(e.target.value)}
            />
          </label>
          {invalid && (
            <p role="alert">Enter at least 12 characters and repeat the same passphrase.</p>
          )}
          <p>
            Includes selected files, stars, matching collection names and linked OCR images. Up to
            60 MB combined. Restore the .odbackup file through Recovery. Empty passphrase fields
            leave copies unencrypted. Save your passphrase separately. Earlier copies stay
            unchanged.
          </p>
        </fieldset>
      )}
      <label>
        <input
          type="checkbox"
          disabled={!auto && invalid}
          checked={auto}
          onChange={(e) => {
            start(e.target.checked);
            say('');
          }}
        />{' '}
        Automatically back up {extra.length ? extra.length + 1 + ' files' : 'this file'} every 15
        seconds while this panel stays open
      </label>
      <p>
        Only changed versions are copied. A cloud-linked folder may upload them. Switching file or
        folder stops the watch. A write already started will finish.
      </p>
      <p role="status">{status}</p>
    </>
  );
}
