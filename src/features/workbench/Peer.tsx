import { useRef, useEffect, useState } from 'react';
import type { Revision } from './notes';
export default function Peer({
  data,
  receive,
}: {
  data: Revision[];
  receive: (r: Revision) => void;
}) {
  const pc = useRef<RTCPeerConnection>(),
    channel = useRef<RTCDataChannel>(),
    sent = useRef(new Set<string>());
  const [input, paste] = useState(''),
    [output, set] = useState(''),
    [status, say] = useState('Disconnected'),
    [open, connect] = useState(false);
  const dispose = () => {
    const peer = pc.current;
    pc.current = undefined;
    channel.current?.close();
    channel.current = undefined;
    peer?.close();
    sent.current.clear();
  };
  useEffect(() => () => dispose(), []);
  function reset() {
    dispose();
    connect(false);
    paste('');
    set('');
    say('Disconnected');
  }
  useEffect(() => {
    if (!open) return;
    const dc = channel.current;
    if (dc?.readyState !== 'open') return;
    const flush = () => {
      for (const r of data) {
        if (dc.bufferedAmount > 100000) return;
        if (!sent.current.has(r.id)) {
          dc.send(JSON.stringify(r));
          sent.current.add(r.id);
        }
      }
    };
    dc.onbufferedamountlow = flush;
    flush();
    return () => {
      dc.onbufferedamountlow = null;
    };
  }, [data, open]);
  async function pair(offer: boolean) {
    say('Preparing connection…');
    try {
      const remote = offer ? undefined : (JSON.parse(input) as RTCSessionDescriptionInit);
      if (remote?.type === 'answer') {
        if (!pc.current || pc.current.signalingState !== 'have-local-offer') throw Error();
        await pc.current.setRemoteDescription(remote);
        paste('');
        set('');
        say('Connecting…');
        return;
      }
      if (!offer && remote?.type !== 'offer') throw Error();
      dispose();
      const peer = new RTCPeerConnection({ iceServers: [] });
      pc.current = peer;
      const attach = (dc: RTCDataChannel) => {
        if (dc.label !== 'notes' || channel.current) {
          dc.close();
          return;
        }
        channel.current = dc;
        dc.onopen = () => {
          if (pc.current === peer) {
            connect(true);
            say('Connected · sharing room history');
            paste('');
            set('');
          }
        };
        dc.onclose = () => {
          if (pc.current === peer) reset();
        };
        dc.onmessage = (e) => {
          if (pc.current !== peer) return;
          try {
            if (typeof e.data !== 'string' || e.data.length > 30000) throw Error();
            const r = JSON.parse(e.data) as Revision;
            receive(r);
          } catch {
            reset();
            say('Invalid message. Disconnected.');
          }
        };
      };
      peer.onconnectionstatechange = () => {
        if (pc.current === peer && peer.connectionState === 'failed') {
          reset();
          say('Connection failed. Try the same local network.');
        }
      };
      if (offer) attach(peer.createDataChannel('notes'));
      else {
        peer.ondatachannel = (e) => attach(e.channel);
        await peer.setRemoteDescription(remote!);
      }
      peer.onicegatheringstatechange = () => {
        if (peer.iceGatheringState === 'complete' && pc.current === peer) {
          set(JSON.stringify(peer.localDescription));
          say(
            offer
              ? 'Give the invitation to the other person.'
              : 'Return this answer to the inviter.',
          );
        }
      };
      await peer.setLocalDescription(offer ? await peer.createOffer() : await peer.createAnswer());
      paste('');
    } catch {
      reset();
      say('Pairing failed. Use a fresh invitation and answer.');
    }
  }
  if (typeof RTCPeerConnection === 'undefined') return null;
  return (
    <details>
      <summary>Pair with another device · optional</summary>
      <p>
        Pair with one trusted person on a reachable network. Both rooms share their entire revision
        histories, including removed text. Use fresh rooms for private work. Connection codes may
        contain network addresses. Transfer them privately. No relay server.
      </p>
      <p role="status">{status}</p>
      {!open && (
        <>
          {!output && <button onClick={() => void pair(true)}>Create invitation</button>}
          {output && (
            <label>
              Your connection code
              <textarea rows={3} value={output} readOnly onFocus={(e) => e.target.select()} />
            </label>
          )}
          <label>
            Paste invitation or answer
            <textarea
              rows={2}
              value={input}
              onChange={(e) => paste(e.target.value)}
              maxLength={32000}
            />
          </label>
          <button disabled={!input.trim()} onClick={() => void pair(false)}>
            Accept code and share
          </button>
        </>
      )}
      <button onClick={reset}>Disconnect</button>
    </details>
  );
}
