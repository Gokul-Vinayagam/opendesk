import { useCallback, useState, useEffect, useRef } from 'react';
import { getSetting, putSetting } from '../../lib/storage';
const preference = 'slides-find-options';
export const labels = {
  matchCase: 'Match case',
  whole: 'Whole words',
  notes: 'Include speaker notes',
  hidden: 'Include hidden slides',
  current: 'Current slide only',
};
export type Option = keyof typeof labels;
export function useFindControls() {
  const dialog = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState(''),
    [replacement, setReplacement] = useState('');
  const [options, setOptions] = useState({
    matchCase: false,
    whole: false,
    notes: false,
    hidden: false,
    current: false,
  });
  const [index, setIndex] = useState(0),
    [message, setMessage] = useState(''),
    [confirm, setConfirm] = useState(false);
  const reset = useCallback((i = 0) => {
    setIndex(i);
    setMessage('');
    setConfirm(false);
  }, []);
  const show = useCallback(() => {
    if (!dialog.current?.open) {
      reset();
      setOpen(true);
      dialog.current?.showModal();
    }
    input.current?.focus();
    input.current?.select();
  }, [reset]);
  useEffect(() => {
    let alive = true;
    void getSetting(preference)
      .then((value) => {
        if (value && alive && !dialog.current?.open)
          setOptions((o) => ({ ...o, matchCase: value.includes('c'), whole: value.includes('w') }));
      })
      .catch(() => {});
    const key = (e: KeyboardEvent) => {
      if (
        !(e.ctrlKey || e.metaKey) ||
        e.shiftKey ||
        e.altKey ||
        e.key.toLowerCase() !== 'f' ||
        e.defaultPrevented
      )
        return;
      if (!dialog.current?.open && document.querySelector('dialog[open], [role="dialog"]')) return;
      e.preventDefault();
      show();
    };
    window.addEventListener('keydown', key);
    return () => {
      alive = false;
      window.removeEventListener('keydown', key);
    };
  }, [show]);
  function toggle(key: Option) {
    reset();
    const next = { ...options, [key]: !options[key] };
    setOptions(next);
    if (key === 'matchCase' || key === 'whole')
      void putSetting(preference, (next.matchCase ? 'c' : '') + (next.whole ? 'w' : '')).catch(
        () => {},
      );
  }
  return {
    dialog,
    input,
    open,
    setOpen,
    query,
    setQuery,
    replacement,
    setReplacement,
    options,
    toggle,
    index,
    setIndex,
    message,
    setMessage,
    confirm,
    setConfirm,
    reset,
    show,
  };
}
