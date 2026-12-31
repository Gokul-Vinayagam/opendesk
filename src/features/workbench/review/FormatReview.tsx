import { lazy, Suspense, useState } from 'react';
import { extension } from './plan';
import type { Request } from './session';
import { useWords } from '../../../lib/locale';
const Panel = lazy(() => import('./Panel'));
export default function FormatReview(props: Request) {
  const t = useWords(),
    [open, toggle] = useState(false);
  if (!extension(props.input.name) || props.input.size > 30000000) return null;
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-label={t('Review formatted changes') + ' · ' + props.input.name}
        onClick={() => toggle(!open)}
      >
        {t('Review formatted changes')}
      </button>
      {open && (
        <Suspense fallback={<p role="status">Loading…</p>}>
          <Panel key={JSON.stringify([props.id, props.input.name, props.hash])} {...props} />
        </Suspense>
      )}
    </div>
  );
}
