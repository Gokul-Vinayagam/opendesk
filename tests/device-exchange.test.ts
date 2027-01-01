import { expect, it, vi, afterEach } from 'vitest';
import { webcrypto } from 'node:crypto';
import {
  Exchange,
  receiveProject,
  serializeProject,
  deviceLimit,
} from '../src/features/projects/deviceExchange';
import { blankBook, type Book } from '../src/features/sheets/model';
import { readNative } from '../src/features/sheets/validate';
import { deck, readDeck } from '../src/features/slides/model';
import {
  defaultSetup,
  paragraph,
  readWriter,
  type WriterDocument,
} from '../src/features/writer/model';
import type { Native } from '../src/features/projects/combine';
afterEach(() => vi.unstubAllGlobals());
function office<T extends Native>(doc: T, read: (s: string) => T) {
  vi.stubGlobal('crypto', webcrypto);
  const files = [doc, { ...structuredClone(doc), id: 'other-device' }];
  const busy = [false, false];
  const frames: unknown[][] = [[], []];
  const peers = files.map(
    (_, i) =>
      new Exchange<T>(
        {
          read,
          current: () => (busy[i] ? undefined : files[i]),
          accept: (d) => {
            files[i] = d;
          },
        },
        !i,
        (frame) =>
          frames[1 - i].push(typeof frame === 'string' ? frame : new Uint8Array(frame).buffer),
        () => {},
      ),
  );
  function deliver(i: number) {
    while (frames[i].length) peers[i].receive(frames[i].shift());
  }
  async function start() {
    await Promise.all(peers.map((p) => p.hello()));
    deliver(0);
    deliver(1);
  }
  function tick(count = 1) {
    for (let j = 0; j < count; j++) {
      for (const i of [0, 1]) {
        deliver(i);
        peers[i].step(() => 0);
      }
    }
  }
  return { files, peers, frames, busy, deliver, start, tick };
}
function edit(book: Book, key: string, input: string) {
  const next = structuredClone(book);
  next.sheets[0].cells[key] = { input };
  return next;
}
it('requires an identical start before sending document content', async () => {
  const book = blankBook();
  const a = new Exchange(
    { read: readNative, current: () => book, accept: () => {} },
    true,
    () => {},
    () => {},
  );
  expect(() => a.receive(new ArrayBuffer(50))).toThrow();
  vi.stubGlobal('crypto', webcrypto);
  await a.hello();
  expect(() => a.receive('opendesk2:' + '0'.repeat(64))).toThrow(/differ/);
});
it('reconciles concurrent cells, keeps local IDs and waits for drafts', async () => {
  const x = office(blankBook(), readNative);
  await x.start();
  x.files[0] = edit(x.files[0], 'A1', '7');
  x.files[1] = edit(x.files[1], 'B1', '=A1*2');
  x.busy[1] = true;
  x.tick(3);
  expect(x.files[1].sheets[0].cells.A1).toBeUndefined();
  x.busy[1] = false;
  x.tick(6);
  expect(x.files[0].sheets[0].cells.B1.input).toBe('=A1*2');
  expect(x.files[1].sheets[0].cells.A1.input).toBe('7');
  expect(x.files[0].id).not.toBe(x.files[1].id);
  const saved = [...x.files];
  x.tick(20);
  for (const i of [0, 1]) expect(x.files[i]).toBe(saved[i]);
});
it('stops on overlap without replacing either edit', async () => {
  const x = office(blankBook(), readNative);
  await x.start();
  x.files[0] = edit(x.files[0], 'A1', 'North');
  x.files[1] = edit(x.files[1], 'A1', 'South');
  expect(() => x.tick(3)).toThrow(/overlap/);
  expect(x.files.map((f) => f.sheets[0].cells.A1.input)).toEqual(['North', 'South']);
});
it('handles fragmented Unicode and new changes during backpressure', async () => {
  const doc: WriterDocument = {
    id: 'local',
    name: 'Story',
    version: 1,
    body: { type: 'doc', content: [paragraph('A')] },
    setup: defaultSetup,
  };
  const x = office(doc, readWriter);
  await x.start();
  const text = 'தமிழ் 👩🏽‍💻 हिंदी'.repeat(10000);
  x.files[0] = { ...doc, body: { type: 'doc', content: [paragraph(text)] } };
  x.peers[0].step(() => (x.frames[1].length > 1 ? 300000 : 0));
  expect(x.frames[1]).toHaveLength(2);
  x.files[0] = { ...x.files[0], setup: { ...defaultSetup, landscape: true } };
  x.tick(10);
  expect(x.files[1].body).toEqual(x.files[0].body);
  expect(x.files[1].setup.landscape).toBe(true);
});
it('shares slide geometry and notes in both directions', async () => {
  const x = office(deck(), readDeck);
  await x.start();
  x.files[1] = structuredClone(x.files[1]);
  x.files[1].slides[0].items[0].x = 239;
  x.tick(5);
  expect(x.files[0].slides[0].items[0].x).toBe(239);
  x.files[0] = structuredClone(x.files[0]);
  x.files[0].slides[0].notes = 'approved';
  x.tick(4);
  expect(x.files[1].slides[0].notes).toBe('approved');
});
it('refuses linked assets, oversized frames and incompatible payloads', async () => {
  const d = deck();
  expect(() => serializeProject({ ...d, attachments: [{ name: 'private', id: '1' }] })).toThrow(
    /attachments/,
  );
  const b = blankBook();
  b.sheets[0].attachments = [{ name: 'private', id: '2' }];
  expect(() => serializeProject(b)).toThrow(/attachments/);
  expect(() => receiveProject(d, d, new Uint8Array(deviceLimit + 1), readDeck)).toThrow();
  expect(() => receiveProject(d, d, serializeProject(blankBook()), readDeck)).toThrow();
  const x = office(d, readDeck);
  await x.start();
  expect(() => x.peers[1].receive(new ArrayBuffer(16385))).toThrow(/size/);
});
it('preserves different local links through two-way edits and sends no attachment IDs', async () => {
  const b = blankBook();
  b.sheets[0].attachments = [{ id: 'local-only', name: 'private.txt' }];
  const x = office(b, readNative);
  x.files[1].sheets[0].attachments = [{ id: 'remote-only', name: 'local.txt' }];
  await x.start();
  x.files[0] = edit(x.files[0], 'C1', 'changed');
  x.peers[0].step(() => 0);
  const payload = x.frames[1]
    .filter((f): f is ArrayBuffer => f instanceof ArrayBuffer)
    .map((f) => new TextDecoder().decode(f))
    .join('');
  expect(payload).toContain('changed');
  expect(payload).not.toContain('local-only');
  x.tick(4);
  x.files[1] = edit(x.files[1], 'D1', 'updated');
  x.tick(4);
  expect(x.files[0].sheets[0].cells.D1.input).toBe('updated');
  expect(x.files.map((f) => f.sheets[0].attachments?.[0].id)).toEqual([
    'local-only',
    'remote-only',
  ]);
});
