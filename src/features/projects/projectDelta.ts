export const projectLimit = 24 * 1024 * 1024;
export const frameLimit = projectLimit + 8;
// Send the changed interval only. Offsets refer to bytes, so a boundary may
// fall inside a Unicode character. Decode only after reconstructing the file.
export function changedBytes(before: Uint8Array, after: Uint8Array) {
  if (!after.length || after.length > projectLimit) throw Error('Invalid update size.');
  let start = 0,
    end = 0;
  const shared = Math.min(before.length, after.length);
  while (start < shared && before[start] === after[start]) start++;
  if (start === before.length && start === after.length) return;
  while (end < shared - start && before[before.length - end - 1] === after[after.length - end - 1])
    end++;
  const packet = new Uint8Array(8 + after.length - start - end);
  const header = new DataView(packet.buffer);
  header.setUint32(0, start);
  header.setUint32(4, end);
  packet.set(after.subarray(start, after.length - end), 8);
  return packet;
}
export function applyBytes(before: Uint8Array, packet: Uint8Array) {
  if (packet.length < 8 || packet.length > frameLimit) throw Error('Invalid update size.');
  const header = new DataView(packet.buffer, packet.byteOffset, 8);
  const start = header.getUint32(0),
    end = header.getUint32(4);
  const length = start + end + packet.length - 8;
  if (start + end > before.length || !length || length > projectLimit)
    throw Error('Invalid update range.');
  const after = new Uint8Array(length);
  after.set(before.subarray(0, start));
  after.set(packet.subarray(8), start);
  after.set(before.subarray(before.length - end), length - end);
  return after;
}
