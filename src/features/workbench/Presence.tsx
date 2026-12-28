import { useEffect, useState, useRef } from 'react';
export default function Presence({
  room,
  author,
  typing,
}: {
  room: string;
  author: string;
  typing: boolean;
}) {
  const [people, set] = useState<string[]>([]);
  const id = useRef(crypto.randomUUID());
  const state = useRef(typing);
  useEffect(() => {
    state.current = typing;
  }, [typing]);
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const tab = id.current;
    const ch = new BroadcastChannel('presence:' + room);
    const others = new Map<string, { label: string; time: number }>();
    function update() {
      for (const [key, p] of others) if (Date.now() - p.time > 6500) others.delete(key);
      set([...others.values()].map((p) => p.label));
    }
    const ping = () => ch.postMessage({ id: tab, author, typing: state.current });
    ch.onmessage = ({ data }) => {
      if (typeof data?.id !== 'string' || typeof data.author !== 'string') return;
      if (data.left) others.delete(data.id);
      else {
        if (!others.has(data.id)) ping();
        others.set(data.id, {
          time: Date.now(),
          label: data.author.slice(0, 40) + (data.typing ? ' (drafting)' : ''),
        });
      }
      update();
    };
    ping();
    const timer = setInterval(() => {
      ping();
      update();
    }, 2000);
    return () => {
      clearInterval(timer);
      ch.postMessage({ id: tab, author, left: true });
      ch.close();
    };
  }, [room, author]);
  return people.length ? <p role="status">Other tabs in this room · {people.join(', ')}</p> : null;
}
