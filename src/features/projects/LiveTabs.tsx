import { useLayoutEffect, useRef } from 'react';
import { PanelsTopLeft } from 'lucide-react';
import { useWords } from '../../lib/locale';
import type { Native } from './combine';
import type { useLive } from './useLive';
import './live.css';

export default function LiveTabs<T extends Native>({
  live,
  busy,
  replace,
}: {
  live: ReturnType<typeof useLive<T>>;
  busy: boolean;
  replace: (doc: T) => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const t = useWords();
  useLayoutEffect(() => {
    live.register({ busy, replace });
    return () => {
      live.register(undefined);
    };
  }, [live, busy, replace]);
  if (typeof BroadcastChannel === 'undefined') return null;
  const label = t('Live tabs');
  return (
    <>
      <button
        type="button"
        className="native-live"
        aria-label={label}
        aria-pressed={live.on}
        aria-haspopup="dialog"
        data-warning={!!live.error || live.waiting}
        title={live.error || label}
        onClick={() => modal.current?.showModal()}
      >
        <PanelsTopLeft size={18} />
      </button>
      <span className="sr-only" aria-live="polite">
        {live.error ||
          (live.on &&
            (live.waiting ? t('Waiting for edits') : t('Updates received') + ' ' + live.updates))}
      </span>
      <dialog ref={modal} className="native-tabs" aria-label={label}>
        <h2>{label}</h2>
        <p>
          Open this project in two tabs of the same browser profile. Enable Live tabs in both to
          follow saved changes, including layout and formatting.
        </p>
        <p>
          Incoming versions reset undo and redo. Finish editing a cell to receive updates.
          Overlapping edits can create a conflict copy. Limit of 8 MiB per project.
        </p>
        {live.error && <p role="alert">{live.error}</p>}
        {live.on && (
          <p>
            {live.waiting ? t('Waiting for edits') : t('Updates received') + ' · ' + live.updates}
          </p>
        )}
        <footer>
          <button type="button" onClick={() => modal.current?.close()}>
            {t('Close')}
          </button>
          <button
            type="button"
            disabled={busy && !live.on}
            onClick={() => {
              live.toggle(!live.on);
              modal.current?.close();
            }}
          >
            {live.on ? t('Stop syncing') : t('Start syncing')}
          </button>
        </footer>
      </dialog>
    </>
  );
}
