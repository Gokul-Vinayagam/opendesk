const encoder = new TextEncoder();
async function key(passphrase: string, salt: Uint8Array<ArrayBuffer>) {
  const source = await crypto.subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
    source,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
export async function protectBackup(
  data: Blob,
  passphrase: string,
  prefix: 'ODB2' | 'ODF1' | 'ODP1' = 'ODB2',
) {
  if (passphrase.length < 12) throw Error('Choose a passphrase of at least 12 characters.');
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const header = new Uint8Array([...encoder.encode(prefix), ...salt, ...iv]);
  const payload = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: header },
    await key(passphrase, salt),
    await data.arrayBuffer(),
  );
  return new Blob([header, payload], { type: 'application/octet-stream' });
}
export async function openBackup(
  data: Blob,
  passphrase: string,
  prefix: 'ODB2' | 'ODF1' | 'ODP1' = 'ODB2',
) {
  const header = new Uint8Array(await data.slice(0, 32).arrayBuffer());
  if (new TextDecoder().decode(header.slice(0, 4)) !== prefix) {
    if (prefix === 'ODP1') throw Error('Choose a protected project package.');
    if (prefix === 'ODF1') throw Error('Choose a protected form answers file.');
    return data;
  }
  if (!passphrase) throw Error('Enter the passphrase and select the file again.');
  if (data.size > 128 * 1024 * 1024 + 2000056 || data.size < 58)
    throw Error('Invalid backup size.');
  try {
    return new Blob([
      await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: header.slice(20), additionalData: header },
        await key(passphrase, header.slice(4, 20)),
        await data.slice(32).arrayBuffer(),
      ),
    ]);
  } catch {
    throw Error('Wrong passphrase or damaged backup. No files restored.');
  }
}
