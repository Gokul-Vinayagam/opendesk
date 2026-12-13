import { useEffect, useState, type MutableRefObject } from 'react';
import { useBlocker } from 'react-router-dom';
import { hasUndoVersion } from '../../lib/storage';
export function useProtection(
  fileId: string,
  dirty: boolean,
  allowNavigation: MutableRefObject<boolean>,
) {
  const [undoAvailable, setUndoAvailable] = useState(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty &&
      !allowNavigation.current &&
      (currentLocation.pathname !== nextLocation.pathname ||
        currentLocation.search !== nextLocation.search),
  );
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  useEffect(() => {
    let active = true;
    void hasUndoVersion(fileId).then((value) => {
      if (active) setUndoAvailable(value);
    });
    return () => {
      active = false;
    };
  }, [fileId]);
  return { blocker, undoAvailable, setUndoAvailable };
}
