import { useRef, useEffect, useState } from 'react';
import { connectionCode, readCode, type GroupRole } from './peerCodes';

export default function Peer<Revision extends { id: string }>({
  kind = 'notes',
  group,
  direct,
  data,
  receive,
}: {
  kind?: 'draft' | 'notes' | 'native-v1' | 'native-group-v1';
  group?: GroupRole;
  direct?: (dc: RTCDataChannel, host: boolean) => () => void;
  data: Revision[];
  receive: (r: Revision) => void;
}) {
  const stop = useRef<() => void>();
  const pc = useRef<RTCPeerConnection>(),
    channel = useRef<RTCDataChannel>(),
    sent = useRef(new Set<string>());
  const [input, paste] = useState(''),
    [output, set] = useState(''),
    [status, say] = useState('Disconnected'),
    [open, connect] = useState(false);
  const timeout = useRef<number>();
  function expire(peer: RTCPeerConnection, ms: number) {
    window.clearTimeout(timeout.current);
    timeout.current = window.setTimeout(() => {
      if (pc.current === peer && channel.current?.readyState !== 'open') {
        reset();
        say('Connection timed out. Try a fresh code.');
      }
    }, ms);
  }
  const dispose = () => {
    stop.current?.();
    stop.current = undefined;
    window.clearTimeout(timeout.current);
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
    if (!open || direct) return;
    const dc = channel.current;
    if (dc?.readyState !== 'open') return;
    const flush = () => {
      for (const r of data) {
        if (dc.bufferedAmount > 100000) return;
        if (!sent.current.has(r.id)) {
          const payload = JSON.stringify(r);
          if (kind === 'draft') {
            for (let i = 0; i < payload.length; i += 12000)
              dc.send(
                JSON.stringify({
                  chunk: payload.slice(i, i + 12000),
                  end: i + 12000 >= payload.length,
                }),
              );
          } else dc.send(payload);
          sent.current.add(r.id);
        }
      }
    };
    dc.onbufferedamountlow = flush;
    flush();
    return () => {
      dc.onbufferedamountlow = null;
    };
  }, [data, open, kind, direct]);
  async function pair(offer: boolean) {
    say('Preparing connection…');
    try {
      const remote = offer ? undefined : readCode(input, group);
      if (remote && !remote.sdp?.includes('a=candidate:')) {
        reset();
        say('The other browser provided no direct network route. Try a local network.');
        return;
      }
      if (remote?.type === 'answer') {
        if (!pc.current || pc.current.signalingState !== 'have-local-offer') throw Error();
        expire(pc.current, 30000);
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
      expire(peer, 120000);
      const attach = (dc: RTCDataChannel) => {
        if (dc.label !== kind || channel.current) {
          dc.close();
          return;
        }
        channel.current = dc;
        let started = false;
        const connected = () => {
          if (started) return;
          started = true;
          if (pc.current === peer) {
            window.clearTimeout(timeout.current);
            connect(true);
            say(direct ? 'Device connected' : 'Connected · sharing room history');
            if (direct) stop.current = direct(dc, offer);
            paste('');
            set('');
          }
        };
        dc.onopen = connected;
        if (dc.readyState === 'open') connected();
        dc.onclose = () => {
          if (pc.current === peer) reset();
        };
        if (direct) return;
        let buffer = '';
        dc.onmessage = (e) => {
          if (pc.current !== peer) return;
          try {
            if (typeof e.data !== 'string' || e.data.length > 30000) throw Error();
            if (kind === 'draft') {
              const { chunk, end } = JSON.parse(e.data) as { chunk: string; end: boolean };
              if (
                typeof chunk !== 'string' ||
                typeof end !== 'boolean' ||
                chunk.length > 12000 ||
                buffer.length + chunk.length > 1000000
              )
                throw Error();
              buffer += chunk;
              if (end) {
                const value = JSON.parse(buffer) as Revision;
                buffer = '';
                receive(value);
              }
            } else receive(JSON.parse(e.data) as Revision);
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
      if (offer) attach(peer.createDataChannel(kind));
      else {
        peer.ondatachannel = (e) => attach(e.channel);
        await peer.setRemoteDescription(remote!);
      }
      peer.onicegatheringstatechange = () => {
        if (peer.iceGatheringState === 'complete' && pc.current === peer) {
          if (!peer.localDescription?.sdp.includes('a=candidate:')) {
            reset();
            say('No direct network route is available. Try a local network.');
            return;
          }
          set(connectionCode(peer.localDescription, group));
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
    <details open={direct ? true : undefined}>
      <summary>
        {group
          ? group === 'host'
            ? 'Invite a guest'
            : 'Connect to the host'
          : 'Pair with another device · optional'}
      </summary>
      <p>
        {!group && 'Pair with one trusted person on a reachable network. '}
        {!direct &&
          'Both rooms share their entire revision histories, including removed text. Use fresh rooms for private work.'}{' '}
        Connection codes may contain network addresses. Transfer them privately. No relay server.
      </p>
      <p role="status">{status}</p>
      {!open && (
        <>
          {group !== 'guest' && !output && (
            <button onClick={() => void pair(true)}>Create invitation</button>
          )}
          {output && (
            <label>
              Your connection code
              <textarea
                aria-label="Your connection code"
                rows={3}
                value={output}
                readOnly
                onFocus={(e) => e.target.select()}
              />
            </label>
          )}
          {(group !== 'host' || output) && (
            <>
              {' '}
              <label>
                Paste invitation or answer
                <textarea
                  aria-label="Paste invitation or answer"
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
        </>
      )}
      <button onClick={reset}>Disconnect</button>
    </details>
  );
}
