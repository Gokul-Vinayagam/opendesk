import { useState } from 'react';
import { Link } from 'react-router-dom';
import { downloadFile, type StoredFile } from '../../lib/storage';
import { fileRoute } from '../../lib/fileRoute';
import { useWords } from '../../lib/locale';
import type { Native } from './combine';
import type { useProject } from './useProject';
import { preparePackage, inspectPackage } from './portable';

type Review =
  Awaited<ReturnType<typeof preparePackage>> | Awaited<ReturnType<typeof inspectPackage>>;
export default function PackageTransfer<T extends Native>({
  device,
}: {
  device: Pick<ReturnType<typeof useProject<T>>['live']['device'], 'current' | 'file' | 'read'>;
}) {
  const [secret, set] = useState(''),
    [confirmation, confirm] = useState(''),
    [plan, show] = useState<Review>(),
    [error, warn] = useState(''),
    [busy, lock] = useState(false),
    [path, link] = useState('');
  const t = useWords();
  function clear() {
    set('');
    confirm('');
    show(undefined);
    link('');
    warn('');
  }
  async function run(work: () => Promise<void>) {
    lock(true);
    warn('');
    link('');
    try {
      await work();
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Could not process this package.');
    } finally {
      lock(false);
    }
  }
  function current(): StoredFile {
    const file = device.file();
    if (!file || !device.current()) throw Error('Finish editing and save before continuing.');
    return file;
  }
  async function preview(file?: File) {
    show(undefined);
    const original = current();
    if (file) {
      const result = await inspectPackage(file, secret, original, device.read);
      set('');
      confirm('');
      show(result);
    } else show(await preparePackage(device.current()!, original));
  }
  async function finish(plan: Review) {
    if ('create' in plan) {
      if (current() !== plan.files[0]) throw Error('Project changed. Review the files again.');
      if (secret !== confirmation) throw Error('Passphrases do not match.');
      const blob = await plan.create(secret);
      const project = plan.files[0];
      downloadFile({
        ...project,
        blob,
        name: project.name + '.odpack',
        size: blob.size,
        type: blob.type,
      });
      clear();
    } else {
      const copy = await plan.save();
      clear();
      link(fileRoute(copy));
    }
  }
  return (
    <section aria-label={t('Protected package')}>
      <p>
        Review the project and its directly linked files before transferring them. Share the
        passphrase separately. Import makes new copies. Up to 100 attachments and 64 MiB in total.
      </p>
      {(!plan || 'create' in plan) && (
        <label>
          {t('Package passphrase')}
          <input
            disabled={busy}
            type="password"
            autoComplete="new-password"
            aria-label={t('Package passphrase')}
            value={secret}
            onChange={(e) => set(e.target.value)}
          />
        </label>
      )}
      {!plan && (
        <>
          <button type="button" disabled={busy} onClick={() => void run(() => preview())}>
            {t('Review files to send')}
          </button>
          <label>
            {t('Inspect received package')}
            <input
              type="file"
              aria-label={t('Inspect received package')}
              accept=".odpack"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void run(() => preview(file));
              }}
            />
          </label>
        </>
      )}
      {plan && (
        <>
          <ul>
            {plan.files.map((f) => (
              <li key={f.id}>
                {f.name} · {f.size.toLocaleString()} bytes
              </li>
            ))}
          </ul>
          {'create' in plan && (
            <label>
              {t('Confirm package passphrase')}
              <input
                type="password"
                disabled={busy}
                autoComplete="new-password"
                aria-label={t('Confirm package passphrase')}
                value={confirmation}
                onChange={(e) => confirm(e.target.value)}
              />
              Use at least 12 characters.
            </label>
          )}
          <button type="button" disabled={busy} onClick={() => void run(() => finish(plan))}>
            {'create' in plan ? t('Download protected package') : t('Save independent copies')}
          </button>
          <button type="button" disabled={busy} onClick={clear}>
            {t('Cancel')}
          </button>
        </>
      )}
      {busy && <p role="status">Processing package…</p>}
      {error && <p role="alert">{error}</p>}
      {path && <Link to={path}>{t('Open saved copy')}</Link>}
    </section>
  );
}
