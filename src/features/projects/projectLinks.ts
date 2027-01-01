import type { Native } from './combine';
type Link = { id: string; name: string };
export function links(doc: Native): Link[] {
  const refs =
    'sheets' in doc ? doc.sheets.flatMap((s) => s.attachments ?? []) : (doc.attachments ?? []);
  const files = new Map<string, Link>();
  for (const ref of refs) {
    if (
      !ref ||
      typeof ref.id !== 'string' ||
      !ref.id ||
      typeof ref.name !== 'string' ||
      !ref.name ||
      (files.has(ref.id) && files.get(ref.id)?.name !== ref.name)
    )
      throw Error('Invalid project attachment reference.');
    files.set(ref.id, ref);
  }
  return [...files.values()];
}
// Live replicas can refer to different local copies of an attachment. Only the
// portable package is allowed to introduce an attachment reference.
export function localLinks<T extends Native>(next: T, local?: T): T {
  if ('sheets' in next) {
    const source = local && 'sheets' in local ? local.sheets : [];
    const ids = new Set(next.sheets.map((s) => s.id));
    if (
      ids.size !== next.sheets.length ||
      source.some((s) => s.attachments?.length && !ids.has(s.id))
    )
      throw Error('Sheet identities changed. Check both copies to protect linked files.');
    const byId = new Map(source.map((s) => [s.id, s.attachments]));
    return { ...next, sheets: next.sheets.map((s) => ({ ...s, attachments: byId.get(s.id) })) };
  }
  return { ...next, attachments: local && !('sheets' in local) ? local.attachments : undefined };
}
export function remapLinks<T extends Native>(doc: T, ids: Map<string, string>): T {
  const replace = (entries?: Link[]) =>
    entries?.map(({ id, name }) => {
      const fresh = ids.get(id);
      if (!fresh) throw Error('Package is missing a linked file.');
      return { id: fresh, name };
    });
  return 'sheets' in doc
    ? { ...doc, sheets: doc.sheets.map((s) => ({ ...s, attachments: replace(s.attachments) })) }
    : { ...doc, attachments: replace(doc.attachments) };
}
