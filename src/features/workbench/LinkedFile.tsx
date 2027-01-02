import SyncProfile from './SyncProfile';
import { officeLink } from './officeLink';
import FormatReview from './review/FormatReview';
import { syncCheck } from './syncCheck';
import CompareLink from './CompareLink';
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { importFiles } from '../../lib/storage';
import { fileRoute } from '../../lib/fileRoute';

import { digest } from './snapshot';
import { useWords } from '../../lib/locale';
import { pullUpdate, supportsPull, compare, pushUpdate, type Binding } from './deviceUpdate';
export default function LinkedFile({
  binding,
  bind,
}: {
  binding: Binding;
  bind: (v?: Binding) => void;
}) {
  const t = useWords(),
    [stamp, recheck] = useState(0),
    [workspaceHash, recordHash] = useState(''),
    [reviewed, record] = useState(''),
    [state, set] = useState(''),
    [route, open] = useState(''),
    [busy, lock] = useState(false),
    [msg, say] = useState('');
  const { handle } = binding;
  const [profile, checkWith] = useState<File>();
  const [auto, start] = useState(false);
  const [eligible, allow] = useState(false);
  const [writing, mark] = useState(false);
  useEffect(() => {
    const task = new AbortController();
    let pending = '';
    let stopped = false,
      timer = 0;
    async function refresh() {
      try {
        if (auto) {
          if (pending) mark(true);
          const result = await syncCheck(binding, pending, task.signal, profile);
          if (stopped) return;
          pending = result.pending;
          set(result.message);
          if (result.base !== binding.base) bind({ ...binding, base: result.base });
        } else {
          const check = await compare(binding, task.signal);
          if (!stopped) {
            set(check.state);
            recordHash(check.hash);
            allow(
              check.state === 'Same content' &&
                supportsPull(handle.name) &&
                supportsPull(check.local.name) &&
                handle.name.split('.').pop()?.toLowerCase() ===
                  check.local.name.split('.').pop()?.toLowerCase(),
            );
            record(supportsPull(check.local.name) ? check.device : '');
            if (check.state === 'Same content' && check.hash !== binding.base)
              bind({ ...binding, base: check.hash });
          }
        }
      } catch (e) {
        if (!stopped) {
          allow(false);
          if (auto) {
            start(false);
            say('Sync paused. ' + (e instanceof Error ? e.message : 'Check permissions.'));
          } else set('Cannot read this link. Check file permissions.');
        }
      } finally {
        if (!stopped) mark(false);
      }
      if (!stopped) timer = window.setTimeout(() => void refresh(), 15000);
    }
    if (!busy) {
      void refresh();
    }
    return () => {
      stopped = true;
      task.abort();
      clearTimeout(timer);
    };
  }, [binding, bind, busy, stamp, auto, handle.name, profile]);
  async function run(write: boolean | 'pull') {
    if (
      write === true &&
      !confirm(
        'Update ' +
          handle.name +
          ' with the last saved workspace version? Close the file in other apps first.',
      )
    )
      return;
    if (
      write === 'pull' &&
      !confirm(
        'Replace the saved workspace version with ' +
          handle.name +
          '? Close editors first. The previous version will be saved in Recovery.',
      )
    )
      return;
    lock(true);
    set('Checking…');
    say('');
    open('');
    try {
      if (write === 'pull') {
        const base = await pullUpdate(binding, reviewed, undefined, profile);
        bind({ ...binding, base });
        say('Updated. Find the previous version in Recovery.');
      } else if (write) {
        const base = await pushUpdate(binding, workspaceHash, undefined, profile);
        bind({ ...binding, base });
        say('Saved and verified.');
      } else {
        const { file, device } = await compare(binding);
        const copy = new File([await file.arrayBuffer()], file.name, { type: file.type });
        if ((await digest(copy)) !== device) throw Error('Source changed. Try again.');
        const f = /\.(opendoc|opensheet|openslides)$/i.test(copy.name)
          ? await (
              await import('./templateFile')
            ).copyProject(
              { ...(await import('../../lib/storage')).createTextFile(copy.name), blob: copy },
              ('Device ' + copy.name.replace(/\.[^.]+$/, '')).slice(0, 80),
            )
          : (await importFiles([copy]))[0];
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
        Checks every 15 seconds while open. Device edits can be imported as separate copies. Start
        two-way sync to allow automatic updates for this session.
      </p>
      {/\.(csv|tsv)$/i.test(handle.name) && (
        <SyncProfile profile={profile} set={checkWith} disabled={auto} />
      )}
      {officeLink.test(handle.name) && (
        <p>
          Use matching, trusted DOCX, XLSX or PPTX files up to 30 MB. Updates copy the entire
          package, including hidden content. Close other editors first. Signed or macro-enabled
          packages are unsupported.
        </p>
      )}
      <p role="status">
        {state} {msg}
      </p>
      {(eligible || auto) && (
        <>
          <p>
            Two-way sync writes saved changes to either copy after two matching checks. Keep this
            view open and close other editors before device updates. A conflict pauses sync.
          </p>
          <button
            type="button"
            disabled={writing}
            onClick={() => {
              if (auto) {
                start(false);
                say('Sync stopped.');
                return;
              }
              if (
                confirm(
                  'Enable automatic writes to both ' +
                    handle.name +
                    ' and the workspace version while this view is open?',
                )
              ) {
                say('');
                start(true);
              }
            }}
          >
            {t(auto ? 'Stop two-way sync' : 'Start two-way sync')}
          </button>
        </>
      )}
      {!auto && (
        <>
          <button
            onClick={() => {
              set('Checking…');
              recheck((v) => v + 1);
            }}
          >
            {t('Check now')}
          </button>
          {reviewed && supportsPull(handle.name) && state.endsWith('changed') && (
            <CompareLink binding={binding} key={reviewed + stamp + state} />
          )}
          {state === 'Device changed' && reviewed && (
            <button onClick={() => void run('pull')}>{t('Update workspace file')}</button>
          )}
          {state === 'Workspace changed' && (
            <button onClick={() => void run(true)}>Update device file</button>
          )}
          {(state === 'Device changed' || state === 'Both copies changed') && (
            <button onClick={() => void run(false)}>Keep device version as a new copy</button>
          )}
          {state.endsWith('changed') && !reviewed && (
            <FormatReview
              id={binding.id}
              input={{
                name: handle.name,
                size: 0,
                arrayBuffer: async () => {
                  const f = await handle.getFile();
                  if (f.size > 30000000) throw Error('Compare files up to 30 MB.');
                  return f.arrayBuffer();
                },
              }}
            />
          )}
          {route && (
            <Link to={route} target="_blank" rel="noopener">
              Open imported copy
            </Link>
          )}
          <button onClick={() => bind()}>Disconnect device file</button>
        </>
      )}
    </fieldset>
  );
}
