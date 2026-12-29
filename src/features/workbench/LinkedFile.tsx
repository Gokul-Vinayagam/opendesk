import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { importFiles } from '../../lib/storage';
import { fileRoute } from '../../lib/fileRoute';

import { digest } from './snapshot';
import { compare, pushUpdate, type Binding } from './deviceUpdate';
export default function LinkedFile({
  binding,
  bind,
}: {
  binding: Binding;
  bind: (v?: Binding) => void;
}) {
  const [state, set] = useState(''),
    [route, open] = useState(''),
    [busy, lock] = useState(false),
    [msg, say] = useState('');
  const { handle } = binding;
  useEffect(() => {
    let stopped = false,
      timer = 0;
    async function refresh() {
      try {
        const check = await compare(binding);
        if (!stopped) {
          set(check.state);
          if (check.state === 'Same content' && check.hash !== binding.base)
            bind({ ...binding, base: check.hash });
        }
      } catch {
        if (!stopped) set('Cannot read this link. Check file permissions.');
      }
      if (!stopped) timer = window.setTimeout(() => void refresh(), 15000);
    }
    if (!busy) void refresh();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [binding, bind, busy]);
  async function run(write: boolean) {
    if (
      write &&
      !confirm(
        'Update ' +
          handle.name +
          ' with the last saved workspace version? Close the file in other apps first.',
      )
    )
      return;
    lock(true);
    say('');
    open('');
    try {
      if (write) {
        const base = await pushUpdate(binding);
        bind({ ...binding, base });
        say('Saved and verified.');
      } else {
        const { file, device } = await compare(binding);
        const copy = new File([await file.arrayBuffer()], file.name, { type: file.type });
        if ((await digest(copy)) !== device) throw Error('Source changed. Try again.');
        const [f] = await importFiles([copy]);
        open(fileRoute(f));
      }
    } catch (e) {
      say(e instanceof Error ? e.message : 'Check file permissions.');
    } finally {
      lock(false);
    }
  }
  return (
    <fieldset disabled={busy}>
      <legend>Linked file · {handle.name}</legend>
      <p>
        Checks every 15 seconds while open. Device edits can be imported as separate copies. Only
        confirmed updates write to the device.
      </p>
      <p role="status">
        {state} {msg}
      </p>
      {state === 'Workspace changed' && (
        <button onClick={() => void run(true)}>Update device file</button>
      )}
      {(state === 'Device changed' || state === 'Both copies changed') && (
        <button onClick={() => void run(false)}>Keep device version as a new copy</button>
      )}
      {route && (
        <Link to={route} target="_blank" rel="noopener">
          Open imported copy
        </Link>
      )}
      <button onClick={() => bind()}>Disconnect device file</button>
    </fieldset>
  );
}
