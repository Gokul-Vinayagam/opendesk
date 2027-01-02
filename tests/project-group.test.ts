import { webcrypto } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import type { Native } from '../src/features/projects/combine';
import { Exchange } from '../src/features/projects/deviceExchange';
import { blankBook, type Book } from '../src/features/sheets/model';
import { readNative } from '../src/features/sheets/validate';
import { deck, readDeck } from '../src/features/slides/model';
import {
  defaultSetup,
  paragraph,
  readWriter,
  type WriterDocument,
} from '../src/features/writer/model';
import { connectionCode, readCode } from '../src/features/workbench/peerCodes';

afterEach(() => vi.unstubAllGlobals());

function group<T extends Native>(start: T, read: (s: string) => T) {
  vi.stubGlobal('crypto', webcrypto);
  const files = [start];
  const links = new Map<number, () => void>();
  const failures = new Map<number, unknown>();
  const saving = new Set<number>();
  async function join(initial = start) {
    const guest = files.length;
    files.push({ ...structuredClone(initial), id: 'guest-' + guest });
    const queues: unknown[][] = [[], []];
    const pair = [0, guest].map(
      (id, side) =>
        new Exchange<T>(
          {
            read,
            current: () => (saving.has(id) ? undefined : files[id]),
            accept: (doc) => {
              files[id] = doc;
            },
          },
          side === 0,
          (frame) =>
            queues[1 - side].push(typeof frame === 'string' ? frame : new Uint8Array(frame).buffer),
          () => {},
          side === 0 ? start : files[id],
        ),
    );
    await Promise.all(pair.map((p) => p.hello()));
    links.set(guest, () =>
      pair.forEach((p, i) => {
        while (queues[i].length) p.receive(queues[i].shift());
        p.step(() => 0);
      }),
    );
    return guest;
  }
  function tick(count = 20) {
    for (let i = 0; i < count; i++)
      for (const [guest, run] of links) {
        try {
          run();
        } catch (error) {
          failures.set(guest, error);
          links.delete(guest);
        }
      }
  }
  return { files, join, tick, failures, links, saving };
}
function edit(book: Book, key: string, input: string) {
  const copy = structuredClone(book);
  copy.sheets[0].cells[key] = { input };
  return copy;
}

it('forwards independent changes, catches up a late guest and keeps other guests after one leaves', async () => {
  const b = blankBook();
  b.sheets[0].attachments = [{ id: 'host-only', name: 'private' }];
  const g = group(b, readNative);
  const first = await g.join(blankLinks(b)),
    second = await g.join(blankLinks(b));
  g.tick();
  g.files[first] = edit(g.files[first], 'A1', '11');
  g.files[second] = edit(g.files[second], 'B1', '=A1*2');
  g.files[0] = edit(g.files[0], 'C1', 'ok');
  g.tick();
  const late = await g.join(blankLinks(b));
  g.saving.add(0);
  g.tick();
  expect(g.files[late].sheets[0].cells.A1).toBeUndefined();
  g.saving.delete(0);
  g.tick();
  expect(g.failures.size).toBe(0);
  for (const [i, book] of g.files.entries()) {
    expect(book.sheets[0].cells).toMatchObject({
      A1: { input: '11' },
      B1: { input: '=A1*2' },
      C1: { input: 'ok' },
    });
    expect(book.sheets[0].attachments).toEqual(i ? undefined : b.sheets[0].attachments);
  }
  g.links.delete(first);
  g.files[late] = edit(g.files[late], 'A1', '15');
  g.tick();
  expect(g.files.map((d) => d.sheets[0].cells.A1.input)).toEqual(['15', '11', '15', '15']);
});
function blankLinks(b: Book) {
  const copy = structuredClone(b);
  delete copy.sheets[0].attachments;
  return copy;
}

it('isolates overlapping edits and rejects a mismatched late join', async () => {
  const g = group(blankBook(), readNative);
  await g.join();
  await g.join();
  g.tick();
  g.files[1] = edit(g.files[1], 'A1', 'North');
  g.files[2] = edit(g.files[2], 'A1', 'South');
  g.tick();
  expect(String(g.failures.get(2))).toContain('overlap');
  expect(g.files.map((f) => f.sheets[0].cells.A1.input)).toEqual(['North', 'North', 'South']);
  await g.join(edit(g.files[0], 'A1', 'wrong'));
  g.tick();
  expect(String(g.failures.get(3))).toContain('differ');
  g.files[0] = edit(g.files[0], 'A1', 'West');
  g.tick();
  expect(g.files.map((f) => f.sheets[0].cells.A1.input)).toEqual([
    'West',
    'West',
    'South',
    'wrong',
  ]);
});

it('relays speaker notes and slide objects through the saved host', async () => {
  const g = group(deck(), readDeck);
  await g.join();
  await g.join();
  g.tick();
  g.files[1] = structuredClone(g.files[1]);
  g.files[1].slides[0].notes = 'Approved';
  g.tick();
  g.files[2] = structuredClone(g.files[2]);
  g.files[2].slides[0].items[0].x = 239;
  g.tick();
  expect(g.failures.size).toBe(0);
  for (const file of g.files) {
    expect(file.slides[0].notes).toBe('Approved');
    expect(file.slides[0].items[0].x).toBe(239);
  }
});

it('combines independent Writer paragraphs and stops before switching projects', async () => {
  const doc: WriterDocument = {
    version: 1,
    name: 'Story',
    id: 'host',
    body: { type: 'doc', content: [paragraph('First'), paragraph('Second')] },
    setup: defaultSetup,
  };
  const g = group(doc, readWriter);
  await g.join();
  await g.join();
  g.tick();
  for (const i of [1, 2]) {
    g.files[i] = structuredClone(g.files[i]);
    g.files[i].body.content![i - 1] = paragraph('Update ' + i);
  }
  g.tick();
  expect(g.failures.size).toBe(0);
  for (const d of g.files)
    expect(d.body.content).toEqual([paragraph('Update 1'), paragraph('Update 2')]);
  g.files[0] = { ...doc, id: 'unrelated' };
  g.tick();
  expect(g.failures.size).toBe(2);
  expect(g.files[1].body.content![0]).toEqual(paragraph('Update 1'));
});

it('keeps private and group codes separate and enforces host and guest roles', () => {
  const offer = { type: 'offer', sdp: 'sdp' } as const,
    answer = { ...offer, type: 'answer' } as const;
  const invite = connectionCode(offer, 'host'),
    reply = connectionCode(answer, 'guest');
  expect(readCode(invite, 'guest')).toEqual(offer);
  expect(readCode(reply, 'host')).toEqual(answer);
  expect(readCode(connectionCode(offer))).toEqual(offer);
  expect(() => readCode(connectionCode(offer), 'guest')).toThrow();
  expect(() => readCode(invite)).toThrow();
  expect(() => readCode(invite, 'host')).toThrow();
  expect(() => readCode(reply, 'guest')).toThrow();
});
it('delivers five independent guest edits through one host without losing cells', async () => {
  const g = group(blankBook(), readNative);
  for (let i = 0; i < 5; i++) await g.join();
  g.tick();
  for (let id = 1; id <= 5; id++) g.files[id] = edit(g.files[id], 'A' + id, 'entry ' + id);
  g.tick(50);
  expect(g.failures.size).toBe(0);
  for (const b of g.files)
    for (let id = 1; id <= 5; id++) expect(b.sheets[0].cells['A' + id].input).toBe('entry ' + id);
});
