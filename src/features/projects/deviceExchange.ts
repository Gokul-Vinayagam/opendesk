import type { Native } from './combine';
import { combineLive } from './liveMerge';

export const deviceLimit = 8 * 1024 * 1024;
export interface DeviceEditor<T extends Native> {
  current: () => T | undefined;
  read: (raw: string) => T;
  accept: (doc: T) => void;
}

const encoder = new TextEncoder();
export function serializeProject(doc: Native) {
  if ('sheets' in doc ? doc.sheets.some((s) => s.attachments?.length) : doc.attachments?.length)
    throw Error('Remove linked attachments from a copy before pairing.');
  // The storage ID is local to each library. Nested IDs still identify objects.
  const bytes = encoder.encode(JSON.stringify({ ...doc, id: '' }));
  if (bytes.length > deviceLimit) throw Error('Device pairing supports files up to 8 MiB.');
  return bytes;
}

export async function fingerprint(bytes: Uint8Array<ArrayBuffer>) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (v) => v.toString(16).padStart(2, '0')).join('');
}

export function receiveProject<T extends Native>(
  base: T,
  local: T,
  bytes: Uint8Array,
  read: (s: string) => T,
) {
  if (!bytes.length || bytes.length > deviceLimit) throw Error('Invalid project size.');
  const raw = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const incoming = read(raw);
  if (incoming.id !== '' || base.id !== local.id) throw Error('Invalid project identity.');
  const next = { ...incoming, id: local.id };
  serializeProject(next);
  if (local === base || JSON.stringify(local) === JSON.stringify(base))
    return { remote: next, next };
  const merged = combineLive(base, local, next, read);
  if (!merged) throw Error('Edits overlap. Sync stopped. Keep both copies and review the changes.');
  return { remote: next, next: merged };
}

// The ordered channel carries a single turn at a time. Both replicas use the
// last transmitted document as their common ancestor, even during a local edit.
export class Exchange<T extends Native> {
  private base: T;
  private acknowledged: T;
  private outgoing?: Uint8Array;
  private offset = 0;
  private chunks: Uint8Array[] = [];
  private length = 0;
  private turn = false;
  private match = false;
  private pending?: Uint8Array;
  private peerDigest = '';
  private localDigest = '';
  private waiting = false;
  private sent = 0;
  private received = 0;
  constructor(
    private editor: DeviceEditor<T>,
    private host: boolean,
    private send: (frame: string | Uint8Array<ArrayBuffer>) => void,
    private report: (status: string) => void,
  ) {
    const doc = editor.current();
    if (!doc) throw Error('Finish editing and save before pairing.');
    this.base = this.acknowledged = doc;
  }
  async hello() {
    this.localDigest = await fingerprint(serializeProject(this.base));
    this.send('opendesk1:' + this.localDigest);
    this.check();
  }
  private check() {
    if (!this.localDigest || !this.peerDigest) return;
    if (this.localDigest !== this.peerDigest)
      throw Error('Starting files differ. Open the same starting copy on both devices.');
    this.match = true;
    this.turn = this.host;
    this.status();
  }
  private status() {
    this.report('Paired · ' + this.sent + ' sent · ' + this.received + ' received');
  }
  receive(frame: unknown) {
    if (!this.peerDigest && typeof frame === 'string' && /^opendesk1:[a-f0-9]{64}$/.test(frame)) {
      this.peerDigest = frame.slice(10);
      this.check();
      return;
    }
    if (!this.match || this.turn) throw Error('Unexpected pairing message.');
    if (frame instanceof ArrayBuffer) {
      if (
        !frame.byteLength ||
        frame.byteLength > 16384 ||
        this.chunks.length >= 512 ||
        this.length + frame.byteLength > deviceLimit
      )
        throw Error('Invalid transfer size.');
      this.chunks.push(new Uint8Array(frame));
      this.length += frame.byteLength;
      return;
    }
    if (frame !== 'turn') throw Error('Unexpected pairing message.');
    if (this.length) {
      this.pending = new Uint8Array(this.length);
      let at = 0;
      for (const data of this.chunks) {
        this.pending.set(data, at);
        at += data.byteLength;
      }
      this.chunks = [];
      this.length = 0;
    }
    this.turn = true;
  }
  step(buffered: () => number) {
    if (!this.match || !this.turn) return;
    if (!this.outgoing) {
      const current = this.editor.current();
      if (!current) {
        if (!this.waiting) this.report('Waiting for this editor to finish and save.');
        this.waiting = true;
        return;
      }
      if (this.waiting) {
        this.waiting = false;
        this.status();
      }
      if (this.pending) {
        const { next, remote } = receiveProject(this.base, current, this.pending, this.editor.read);
        this.base = remote;
        this.pending = undefined;
        this.received++;
        this.status();
        if (JSON.stringify(next) === JSON.stringify(this.base)) this.acknowledged = next;
        else this.acknowledged = this.base;
        this.editor.accept(next);
        // Wait for the accepted edit to finish saving before passing the turn.
        return;
      }
      if (current !== this.acknowledged) {
        this.outgoing = serializeProject(current);
        this.base = this.acknowledged = current;
      }
    }
    if (this.outgoing) {
      while (this.offset < this.outgoing.length) {
        if (buffered() > 256 * 1024) return;
        this.send(this.outgoing.slice(this.offset, this.offset + 16384));
        this.offset += 16384;
      }
      this.outgoing = undefined;
      this.offset = 0;
      this.sent++;
      this.status();
    }
    this.turn = false;
    this.send('turn');
  }
}
