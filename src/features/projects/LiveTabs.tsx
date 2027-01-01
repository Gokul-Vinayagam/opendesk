import { useLayoutEffect, useRef, useState } from 'react';
import { PanelsTopLeft } from 'lucide-react';
import { useWords } from '../../lib/locale';
import type { Native } from './combine';
import type { useProject } from './useProject';
import DevicePair from './DevicePair';
import './live.css';

export default function LiveTabs<T extends Native>({
  live,
  busy,
  replace,
}: {
  live: ReturnType<typeof useProject<T>>['live'];
  busy: boolean;
  replace: (doc: T) => void;
}) {
  const [pair, setPair] = useState(false);
  const [notice, report] = useState('');
  const [reset, clear] = useState(0);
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
        aria-pressed={live.on || pair}
        aria-haspopup="dialog"
        data-warning={!!live.error || live.waiting || (pair && !notice.startsWith('Paired'))}
        title={live.error || notice || label}
        onClick={() => modal.current?.showModal()}
      >
        <PanelsTopLeft size={18} />
      </button>
      <span className="sr-only" aria-live="polite">
        {live.error ||
          notice ||
          (live.on &&
            (live.waiting ? t('Waiting for edits') : t('Updates received') + ' ' + live.updates))}
      </span>
      <dialog
        onClose={() => {
          if (!pair) clear((n) => n + 1);
        }}
        ref={modal}
        className="native-tabs"
        aria-label={label}
      >
        <h2>{label}</h2>
        {!pair && (
          <>
            <p>
              Open this project in two tabs of the same browser profile. Enable Live tabs in both to
              follow saved changes, including layout and formatting.
            </p>
            <p>
              Incoming versions reset undo and redo. Finish editing a cell to receive updates.
              Overlapping edits can create a conflict copy. Limit of 24 MiB per project.
            </p>
          </>
        )}
        {live.error && <p role="alert">{live.error}</p>}
        {live.on && (
          <p>
            {live.waiting ? t('Waiting for edits') : t('Updates received') + ' · ' + live.updates}
          </p>
        )}
        {!live.on && (
          <DevicePair
            key={reset}
            device={live.device}
            pair={pair}
            setPair={setPair}
            notice={notice}
            report={report}
          />
        )}
        <footer>
          <button type="button" onClick={() => modal.current?.close()}>
            {t('Close')}
          </button>
          {!pair && (
            <button
              type="button"
              disabled={busy && !live.on}
              onClick={() => {
                report('');
                live.toggle(!live.on);
                modal.current?.close();
              }}
            >
              {live.on ? t('Stop syncing') : t('Start syncing')}
            </button>
          )}
        </footer>
      </dialog>
    </>
  );
}
