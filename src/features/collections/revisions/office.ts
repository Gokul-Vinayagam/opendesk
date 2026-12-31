import { loadOffice } from '../../files/officeCopy';
import { type Changes, textGroups, writeCopy } from '../../slides/preserve';
import { Revision } from './rules';
import { finish, type Request } from './transform';
export async function office({ file, rules }: Request, signal: AbortSignal) {
  const source = await loadOffice(new File([file.blob], file.name), signal);
  const edit = new Revision(rules),
    changes: Changes = new Map();
  for (const [i, path] of source.paths.entries()) {
    signal.throwIfAborted();
    const changesHere = new Map<number, string>();
    for (const group of textGroups(source, i, true)) {
      if (group[0].numeric) continue;
      edit.group(group, changesHere, (source.labels?.[i] ?? path) + ' · ' + group[0].name);
    }
    if (changesHere.size) changes.set(i, changesHere);
    await new Promise((r) => setTimeout(r, 0));
  }
  if (!changes.size) return;
  const copy = await writeCopy(source, changes, signal);
  return finish(crypto.randomUUID(), 'Revised ' + file.name, copy, edit);
}
