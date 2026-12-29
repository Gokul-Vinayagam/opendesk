import type { StoredFile } from '../../lib/storage';
export async function projectLines(file: Pick<StoredFile, 'blob' | 'name'>, template = false) {
  if (file.blob.size > 30_000_000) throw Error('Review files up to 30 MB.');
  if (!template && /\.(odt|rtf)$/i.test(file.name)) {
    const { importWriter } = await import('../writer/import');
    const { plainText } = await import('../writer/model');
    const { body } = await importWriter(
      new File([file.blob], file.name),
      new AbortController().signal,
    );
    return plainText(body).split(/\r?\n/);
  }
  const raw = new TextDecoder('utf-8', { fatal: true }).decode(await file.blob.arrayBuffer());
  if (/\.opendoc$/i.test(file.name)) {
    const { readWriter, plainText } = await import('../writer/model');
    const d = readWriter(raw);
    return [d.setup, d.setup.first, d.setup.even]
      .flatMap((v) => (v ? [v.header, v.footer] : []))
      .concat(plainText(d.body).split(/\r?\n/));
  }
  if (/\.opensheet$/i.test(file.name)) {
    const { readNative } = await import('../sheets/validate');
    return readNative(raw).sheets.flatMap((s) =>
      template && (s.protected || s.pivot)
        ? []
        : Object.entries(s.cells).flatMap(([key, c]) =>
            template
              ? c.input.startsWith('=')
                ? []
                : [c.input]
              : [s.name + '!' + key + ' ' + c.input],
          ),
    );
  }
  if (/\.openslides$/i.test(file.name)) {
    const { readDeck } = await import('../slides/model');
    return readDeck(raw).slides.flatMap((s) => [
      s.notes,
      ...s.items.flatMap((o) =>
        o.kind === 'text'
          ? [o.text]
          : template
            ? []
            : [o.text, ...(o.rows ?? []).map((row) => row.join('\t'))],
      ),
    ]);
  }
  return raw.split(/\r?\n/);
}
export async function discoverFields(id: string, existing: string) {
  const { getFile } = await import('../../lib/storage');
  const file = await getFile(id);
  if (!file) throw Error('Select a saved project.');
  const fields = new Set(
    existing
      .split(/\r?\n/)
      .map((v) => v.split('=')[0].trim())
      .filter(Boolean),
  );
  const added: string[] = [];
  for (const line of await projectLines(file, true)) {
    for (const match of line.matchAll(/\{\{([^{}]+)\}\}/g)) {
      const key = match[1].trim();
      if (!key || key.length > 80 || /[=\r\n]/.test(key))
        throw Error('Check for an invalid template field name.');
      if (fields.has(key)) continue;
      fields.add(key);
      added.push(key + '=');
      if (fields.size > 100) throw Error('Use up to 100 distinct fields.');
    }
  }
  const result = [existing.trimEnd(), ...added].filter(Boolean).join('\n');
  if (result.length > 12000) throw Error('Reduce the template values to 12,000 characters.');
  return { result, count: added.length };
}
export function differences(local: string[], device: string[]) {
  let first = 0;
  while (first < local.length && local[first] === device[first]) first++;
  let a = local.length,
    b = device.length;
  while (a > first && b > first && local[a - 1] === device[b - 1]) {
    a--;
    b--;
  }
  const sample = (lines: string[], end: number) =>
    lines
      .slice(first, Math.min(first + 30, end))
      .map((v, i) => String(first + i + 1) + ' · ' + v.slice(0, 300) + (v.length > 300 ? '…' : ''))
      .join('\n');
  return { local: sample(local, a), device: sample(device, b), left: a - first, right: b - first };
}
