import { CFB } from 'xlsx';
// A small, newly generated binary PPT fixture with an obsolete slide record.
const cfb: {
  utils: { cfb_new: () => unknown; cfb_add: (f: unknown, name: string, data: Uint8Array) => void };
  write: (f: unknown, options: { type: 'buffer' }) => Uint8Array;
} = CFB;
function block(id: number, bytes: Buffer, container = false) {
  const head = Buffer.alloc(8);
  head.writeUInt16LE(container ? 15 : 0);
  head.writeUInt16LE(id, 2);
  head.writeUInt32LE(bytes.length, 4);
  return Buffer.concat([head, bytes]);
}
export function legacyBytes(encrypted = false) {
  const current = Buffer.alloc(32);
  current.writeUInt32LE(encrypted ? 0xf3d1c4df : 0xe391c05f, 4);
  const persist = Buffer.alloc(20);
  persist.writeUInt32LE(2);
  const list = block(
    4080,
    Buffer.concat([block(1011, persist), block(4000, Buffer.from('தமிழ் report', 'utf16le'))]),
    true,
  );
  const root = block(1000, list, true);
  const page = block(1006, block(1036, block(0xf00d, block(4008, Buffer.from('Budget')))), true);
  const old = block(1006, block(4008, Buffer.from('deleted')), true);
  const dir = Buffer.alloc(12);
  dir.writeUInt32LE((2 << 20) + 1);
  dir.writeUInt32LE(0, 4);
  dir.writeUInt32LE(root.length, 8);
  const records = Buffer.concat([root, page, old]);
  const info = Buffer.alloc(28);
  info.writeUInt32LE(records.length, 12);
  info.writeUInt32LE(1, 16);
  const prefix = Buffer.concat([records, block(6002, dir)]);
  current.writeUInt32LE(prefix.length, 8);
  const f = cfb.utils.cfb_new();
  cfb.utils.cfb_add(f, 'PowerPoint Document', Buffer.concat([prefix, block(4085, info)]));
  cfb.utils.cfb_add(f, 'Current User', block(4086, current));
  return Buffer.from(cfb.write(f, { type: 'buffer' }));
}
