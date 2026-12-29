import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { fileRoute } from '../../lib/fileRoute';
import { getFile } from '../../lib/storage';
import { useWords } from '../../lib/locale';
import { prepare } from './native';
import { stamp } from './journal';
import type { Fork } from './useProject';
import type { Decisions } from './combine';
type Plan = Awaited<ReturnType<typeof prepare>>;
export default function Compare({ fork, close }: { fork: Fork; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const t = useWords(),
    [plan, set] = useState<Plan>(),
    [error, warn] = useState(''),
    [busy, lock] = useState(false),
    [output, link] = useState(''),
    [selected, choose] = useState<Decisions>({});
  const [version, mark] = useState(''),
    [refresh, reload] = useState(0);
  useEffect(() => {
    const box = dialog.current!;
    box.showModal();
    return () => box.close();
  }, []);
  useEffect(() => {
    let active = true;
    void getFile(fork.base.id)
      .then(async (file) => {
        if (!file)
          throw Error(
            'The original was removed. Your copy is safe. Check the recycle bin for the original.',
          );
        const result = await prepare(fork, file);
        if (active) {
          mark(stamp(file));
          set(result);
        }
      })
      .catch((e) => {
        if (active) warn(e instanceof Error ? e.message : 'Could not compare these versions.');
      });
    return () => {
      active = false;
    };
  }, [fork, refresh]);
  async function save() {
    if (!plan) return;
    lock(true);
    warn('');
    try {
      const [original, copy] = await Promise.all([getFile(fork.base.id), getFile(fork.copy.id)]);
      if (!original || stamp(original) !== version)
        throw Error('Original changed again. Refresh comparison before saving.');
      if (!copy || stamp(copy) !== stamp(fork.copy))
        throw Error('The copy changed. Reopen the saved files to review the latest versions.');
      link(fileRoute(await plan.save(selected)));
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Unable to save.');
    } finally {
      lock(false);
    }
  }
  const left = plan ? plan.conflicts - Object.keys(selected).length : 0;
  return (
    <dialog
      ref={dialog}
      className="project-review"
      aria-labelledby="comparison-title"
      onCancel={close}
    >
      <header>
        <h2 id="comparison-title">{t('Compare versions')}</h2>
        <button onClick={close}>{t('Close')}</button>
      </header>
      {error && <p role="alert">{error}</p>}
      {!plan && !error && <p role="status">Reading saved versions…</p>}
      {plan && (
        <>
          <p>
            {plan.count} differences · {left} decisions left. Changes made on only one side are
            included automatically. Review positions, formatting and calculations in the new file.
            Both source files stay intact.
          </p>
          <div className="project-diffs">
            {plan.entries.map(({ label, choice, side, before, mine, other }, i) => (
              <fieldset key={i} disabled={busy || !!output}>
                <legend>{label}</legend>
                <details>
                  <summary>Before edits</summary>
                  <p>{before}</p>
                </details>
                {(['mine', 'other'] as const).map((key) => (
                  <label key={key}>
                    {choice ? (
                      <input
                        type="radio"
                        name={'choice' + choice}
                        checked={selected[choice] === key}
                        onChange={() => choose({ ...selected, [choice]: key })}
                      />
                    ) : side === key ? (
                      '✓ '
                    ) : (
                      ''
                    )}
                    <strong>{key === 'mine' ? 'My copy' : 'Original'}</strong>
                    <span>{key === 'mine' ? mine : other}</span>
                  </label>
                ))}
              </fieldset>
            ))}
          </div>
          {plan.count > plan.entries.length && (
            <p>Showing the first 100 differences and every conflict.</p>
          )}
        </>
      )}
      <footer>
        <button
          disabled={busy}
          onClick={() => {
            set(undefined);
            warn('');
            link('');
            choose({});
            reload(refresh + 1);
          }}
        >
          Refresh comparison
        </button>
        {output ? (
          <Link to={output}>Open combined copy</Link>
        ) : (
          <button disabled={!plan || busy || left > 0} onClick={() => void save()}>
            {t('Save combined copy')}
          </button>
        )}
      </footer>
    </dialog>
  );
}
