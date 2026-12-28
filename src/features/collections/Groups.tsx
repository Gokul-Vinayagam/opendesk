import { useState } from 'react';
import { Modal } from './Review';
import { revise, type Group, type Edit } from './library';
export type Command =
  | 'New collection'
  | 'Rename collection'
  | 'Delete collection'
  | 'Add to collection'
  | 'Remove from collection';
interface Props {
  action: Command;
  current?: Group;
  list: Group[];
  ids: string[];
  close: () => void;
  finish: (groups: Group[], id: string) => void;
}
export function GroupDialog({ action, current, list, ids, close, finish }: Props) {
  const [name, set] = useState(action === 'Rename collection' ? (current?.name ?? '') : '');
  const [target, choose] = useState(
    list.find((g) => g.id !== current?.id)?.id ?? list[0]?.id ?? '',
  );
  const [error, report] = useState(''),
    [saving, lock] = useState(false);
  const naming = action === 'New collection' || action === 'Rename collection';
  async function submit() {
    const id = current?.id ?? '';
    const edit: Edit =
      action === 'New collection'
        ? { action: 'new', ids, name }
        : action === 'Rename collection'
          ? { action: 'rename', id, name }
          : action === 'Delete collection'
            ? { action: 'delete', id }
            : action === 'Add to collection'
              ? { action: 'add', id: target, ids }
              : { action: 'remove', id, ids };
    lock(true);
    try {
      const next = await revise(edit);
      finish(next, edit.action === 'new' ? next[0].id : edit.action === 'delete' ? '' : edit.id);
    } catch (e) {
      report(e instanceof Error ? e.message : 'Could not update collection.');
      lock(false);
    }
  }
  return (
    <Modal title={action} close={close} locked={saving}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {naming && (
          <label>
            Collection name
            <input
              value={name}
              autoFocus
              required
              maxLength={64}
              onChange={(e) => set(e.target.value)}
            />
          </label>
        )}
        {action === 'Add to collection' && (
          <label>
            Destination
            <select value={target} onChange={(e) => choose(e.target.value)}>
              {list.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <p>
          {action === 'Delete collection'
            ? 'Remove “' +
              current?.name +
              '” from your collections. The original files will remain in All files.'
            : action === 'Remove from collection'
              ? 'Remove ' +
                ids.length +
                ' selected from “' +
                current?.name +
                '”. All files will keep the originals.'
              : action === 'Rename collection'
                ? 'Filenames stay the same.'
                : ids.length +
                  ' selected. Collections link to your local files without copying them.'}
        </p>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" disabled={saving} onClick={close}>
            Cancel
          </button>
          <button className="primary-button" disabled={saving || (naming && !name.trim())}>
            {action}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
