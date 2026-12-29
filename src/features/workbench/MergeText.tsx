import { useState } from 'react';
import { Link } from 'react-router-dom';
import { fileRoute } from '../../lib/fileRoute';
import type { Binding } from './deviceUpdate';
import { saveResolution, combineText, type textRegions } from './reconcile';
export type MergeSource = { regions: ReturnType<typeof textRegions>; hash: string; device: string };
export default function MergeText({ source, binding }: { source: MergeSource; binding: Binding }) {
  const { workspace, device, prefix, suffix } = source.regions;
  const [lines, set] = useState(workspace),
    [busy, lock] = useState(false),
    [msg, say] = useState(''),
    [path, open] = useState('');
  function change(next: string[]) {
    set(next);
    open('');
    say('');
  }
  async function save() {
    lock(true);
    say('');
    open('');
    try {
      const result = await saveResolution(
        binding,
        source.hash,
        source.device,
        combineText(source.regions, lines),
      );
      open(fileRoute(result));
      say('Saved ' + result.name + '. Both source files are unchanged.');
    } catch (e) {
      say(e instanceof Error ? e.message : 'Cannot save the merged copy.');
    } finally {
      lock(false);
    }
  }
  return (
    <details>
      <summary>Merge into a separate text copy</summary>
      <p>
        Keep {prefix.length} matching lines at the beginning and {suffix.length} at the end. Choose
        the changed lines and edit them below. Both keeps the workspace region first and may repeat
        text. The copy uses LF line endings.
      </p>
      <fieldset disabled={busy}>
        <button onClick={() => change(workspace)}>Workspace lines</button>
        <button onClick={() => change(device)}>Device lines</button>
        <button onClick={() => change([...workspace, ...device])}>Both</button>
        <button onClick={() => change([])}>Remove changed lines</button>
        <label>
          Replacement lines
          <textarea
            rows={8}
            value={lines.join('\n')}
            onChange={(e) => change(e.target.value.split('\n'))}
          />
        </label>
        <button onClick={() => void save()}>Save merged copy</button>
      </fieldset>
      <p role="status">{msg}</p>
      {path && (
        <Link target="_blank" rel="noopener" to={path}>
          Open merged copy
        </Link>
      )}
    </details>
  );
}
