import { useTools } from './context';
import { plainText } from '../model';
import { useState } from 'react';
export function SecondView() {
  const { doc, toggle } = useTools();
  const [horizontal, flip] = useState(false);
  return (
    <aside className={'wd-second' + (horizontal ? ' horizontal' : '')} aria-label="Second view">
      <header>
        Live text{' '}
        <button onClick={() => flip(!horizontal)}>{horizontal ? 'Side by side' : 'Stack'}</button>
        <button onClick={() => toggle('Split window')}>Close split</button>
      </header>
      <pre>{plainText(doc.body)}</pre>
    </aside>
  );
}
export function Status() {
  const { state, baseline, open, reading, toggle } = useTools();
  return (
    <div className="wd-status">
      {reading ? (
        <button onClick={() => toggle('Read mode')}>Exit read mode</button>
      ) : (
        <>
          <button
            title="Keep recovery drafts even when autosave is paused"
            aria-pressed={state.auto}
            onClick={state.toggleAuto}
          >
            Autosave {state.auto ? 'on' : 'off'}
          </button>
          {baseline && <button onClick={() => open('Review changes')}>Tracking</button>}
          <button aria-label="Share document" onClick={() => open('Share')}>
            Share
          </button>
        </>
      )}
    </div>
  );
}
