import { unzipSync, zipSync, strToU8, type Zippable } from 'fflate';
export function unpack(data: ArrayBuffer | Uint8Array, maxFiles = 400, maxBytes = 100_000_000) {
  const seen = new Set<string>();
  let size = 0,
    count = 0;
  try {
    return unzipSync(new Uint8Array(data), {
      filter: (file) => {
        size += file.originalSize;
        if (++count > maxFiles || size > maxBytes || file.originalSize > 40_000_000)
          throw new Error('limit');
        if (
          file.name.split('/').includes('..') ||
          file.name.startsWith('/') ||
          file.name.includes('\\')
        )
          throw new Error('path');
        if (file.name.endsWith('/')) return false;
        if (seen.has(file.name) || file.name === '__proto__')
          throw new Error('duplicate or reserved part');
        seen.add(file.name);
        return true;
      },
    });
  } catch {
    throw new Error(
      'Cannot read this archive: it is corrupt, encrypted, contains unsafe paths or exceeds the safe expansion limit.',
    );
  }
}
export function pack(files: { name: string; data: Uint8Array }[]) {
  const entries: Zippable = {};
  for (const f of files) {
    if (Object.hasOwn(entries, f.name))
      throw new Error('Duplicate archive names. Use a naming template with {index}.');
    entries[f.name] = f.data;
  }
  return zipSync(entries, { level: 6 });
}
export function odtZip(
  content: string,
  images: { name: string; data: Uint8Array; type: string }[],
) {
  const entries: Zippable = {
    mimetype: [strToU8('application/vnd.oasis.opendocument.text'), { level: 0 }],
    'content.xml': strToU8(content),
    'META-INF/manifest.xml': strToU8(
      '<?xml version="1.0"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>' +
        images
          .map(
            (i) =>
              `<manifest:file-entry manifest:full-path="${i.name}" manifest:media-type="${i.type}"/>`,
          )
          .join('') +
        '</manifest:manifest>',
    ),
  };
  for (const i of images) entries[i.name] = i.data;
  return zipSync(entries);
}
