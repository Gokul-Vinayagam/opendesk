import RecoverCopy from './RecoverCopy';
import type { StoredFile } from '../../lib/storage';
import BackupFiles from './BackupFiles';
import { useWords } from '../../lib/locale';
import { protectBackup, openBackup } from '../../lib/protectedBackup';
import { useState } from 'react';
import { createTextFile, downloadFile } from '../../lib/storage';
import { exportLibrary, unpackLibrary, restoreLibrary } from '../../lib/backup';
export default function Backup() {
  const t = useWords(),
    [preview, inspect] = useState<StoredFile[]>();
  const [pairs, allowPairs] = useState(false);
  const [selection, choose] = useState<string[]>();
  const [password, change] = useState(''),
    [repeat, confirmPassword] = useState('');
  const [merge, toggle] = useState(false),
    [settings, include] = useState(false);
  const [busy, lock] = useState(false),
    [msg, say] = useState('');
  async function run(file?: File, browse = false) {
    lock(true);
    inspect(undefined);
    say('Checking files…');
    try {
      if (file) {
        const files = await unpackLibrary(await openBackup(file, password));
        if (browse) {
          if (!files.some((f) => !f.id.startsWith('ocr-asset.'))) throw Error('No files found.');
          inspect(files);
          change('');
          confirmPassword('');
          say('Backup checked. Choose a version to restore.');
          return;
        }
        if (
          !confirm(
            'Restore missing files from this backup of ' +
              files.length +
              ' entries and ' +
              (files.groups?.length ?? 0) +
              ' collections? Existing and recycled file IDs will be skipped.' +
              (files.profile
                ? settings
                  ? merge
                    ? ' Add missing named entries up to each category limit. Existing names and glossary terms stay unchanged.'
                    : ' Restore missing settings categories only.'
                  : ' Workspace settings will be skipped.'
                : ''),
          )
        ) {
          say('Cancelled.');
          return;
        }
        if (!pairs && files.profile) delete files.profile['translation-pairs'];
        const n = await restoreLibrary(files, settings, merge);
        say(
          n +
            ' entries restored. ' +
            (files.length - n) +
            ' already present or in the recycle bin.',
        );
      } else {
        if (password && password !== repeat) throw Error('Passphrases do not match.');
        const data = await exportLibrary(settings, selection, pairs);
        const blob = password ? await protectBackup(data, password) : data;
        downloadFile({
          ...createTextFile('OpenDesk-' + new Date().toISOString().slice(0, 10) + '.odbackup'),
          type: blob.type,
          blob,
          size: blob.size,
        });
        say('Download requested. Keep the backup in a safe place.');
      }
      change('');
      confirmPassword('');
    } catch (e) {
      say(e instanceof Error ? e.message : 'Unable to complete the backup.');
    } finally {
      lock(false);
    }
  }
  return (
    <details>
      <summary>{t('Portable library backup')}</summary>
      <p>
        Export selected files or all active files, including linked project files, collections,
        names and stars. Matching collection names or IDs are skipped. Up to 1,000 files including
        OCR assets and 128 MiB. Other settings, draft rooms, version history and deleted files stay
        here. Leave the passphrase empty for an unencrypted backup. Enter it before choosing a
        protected backup to restore. Lost passphrases cannot be recovered. Restore only backups you
        trust.
      </p>
      <BackupFiles busy={busy} selection={selection} choose={choose} />
      <label>
        <input
          type="checkbox"
          disabled={busy}
          checked={settings}
          onChange={(e) => include(e.target.checked)}
        />
        {t('Include workspace settings')}
      </label>
      <p>
        Opt in before export or restore to include Writer templates, named layouts, glossary terms
        and extension recipes, plus language, theme and accent. Refresh to load restored
        preferences. By default restore skips categories with content. Templates can contain private
        text. Use a passphrase for sensitive material.
      </p>
      {settings && (
        <>
          <label>
            <input
              type="checkbox"
              disabled={busy}
              checked={pairs}
              onChange={(e) => allowPairs(e.target.checked)}
            />
            {t('Include translation pairs')}
          </label>
          <p>
            Applies to export and restore. Translation pairs can contain private text. Merging keeps
            current translations for matching source text. Up to 1,000 pairs.
          </p>
        </>
      )}
      {settings && (
        <label>
          <input type="checkbox" checked={merge} onChange={(e) => toggle(e.target.checked)} />{' '}
          {t('Merge missing names on restore')} · Keep existing names and glossary. Add up to 12
          layouts, 50 recipes and 100 templates in total.
        </label>
      )}
      <label>
        Backup passphrase (optional)
        <input
          autoComplete="new-password"
          type="password"
          value={password}
          disabled={busy}
          onChange={(e) => change(e.target.value)}
        />
      </label>
      {password && (
        <label>
          Repeat for export only
          <input
            type="password"
            autoComplete="new-password"
            disabled={busy}
            value={repeat}
            onChange={(e) => confirmPassword(e.target.value)}
          />
        </label>
      )}
      <button disabled={busy || selection?.length === 0} onClick={() => void run()}>
        {t('Download library backup')}
      </button>
      <label>
        {t('Restore library backup')}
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
      <label>
        Browse backup for a separate copy
        <input
          type="file"
          accept=".odbackup"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void run(file, true);
          }}
        />
      </label>
      <p role="status">{msg}</p>
      {preview && (
        <RecoverCopy
          files={preview}
          close={() => {
            inspect(undefined);
            say('');
          }}
        />
      )}
    </details>
  );
}
