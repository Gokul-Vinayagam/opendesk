import { useEffect, useRef, useState } from 'react';
import type { Item, Slide } from '../model';
export function sound(name: Slide['sound']) {
  if (!name || !window.AudioContext) return;
  try {
    const c = new AudioContext(),
      o = c.createOscillator(),
      gain = c.createGain();
    o.frequency.value = name === 'Bell' ? 880 : name === 'Pop' ? 440 : 1600;
    const t = c.currentTime,
      length = name === 'Bell' ? 0.48 : name === 'Pop' ? 0.15 : 0.06;
    if (name === 'Pop') o.frequency.exponentialRampToValueAtTime(180, t + length);
    gain.gain.setValueAtTime(0.075, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(gain).connect(c.destination);
    o.start();
    o.stop(t + length);
    setTimeout(() => void c.close().catch(() => {}), 1500);
  } catch {
    return;
  }
}
export type Playback = {
  notes?: boolean;
  countdown?: number;
  rehearse?: boolean;
  read?: boolean;
  record?: (timings: Map<string, number>) => void;
};
export function usePlayback(
  opt: Playback,
  s: Slide,
  step: number,
  order: number[],
  ids: string[],
  jump: (pos: number) => void,
  host: React.RefObject<HTMLElement>,
) {
  const [msg, say] = useState('');
  const timings = useRef(new Map<string, number>());
  const time = useRef(0);
  const previous = useRef<Slide>();
  useEffect(() => {
    if (s.sound) sound(s.sound);
    time.current = performance.now();
    const last = previous.current;
    previous.current = s;
    if (
      last &&
      s.transition === 'morph' &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      const frames = host.current?.querySelectorAll<HTMLElement>('.slide-object');
      s.items.forEach((o, i) => {
        const p = last.items.find((a) => a.id === o.id) ?? last.items[i];
        if (!p || p.kind !== o.kind) return;
        frames?.[i]?.animate(
          [
            {
              left: p.x / 12.8 + '%',
              top: p.y / 7.2 + '%',
              width: p.width / 12.8 + '%',
              height: p.height / 7.2 + '%',
              transform: 'rotate(' + p.rotation + 'deg)',
            },
            {},
          ],
          { duration: 1000 * (s.duration ?? 0.4), easing: 'ease-in-out' },
        );
      });
    }
    if (!opt.read || !window.speechSynthesis) return;
    const voice = speechSynthesis.getVoices().find((v) => v.localService);
    if (!voice) {
      const id = window.setTimeout(() => say('No local voice is available.'), 0);
      return () => clearTimeout(id);
    }
    const text = s.notes || s.items.map((v) => v.text).join('. ');
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    speechSynthesis.speak(utterance);
    return () => speechSynthesis.cancel();
  }, [host, opt.read, s]);
  useEffect(() => {
    if (!opt.rehearse) return;
    const id = s.id,
      start = (time.current = performance.now()),
      times = timings.current;
    return () => {
      times.set(
        id,
        Math.min(3600, Math.max(1, Math.round((performance.now() - start) / 100) / 10)),
      );
    };
  }, [opt.rehearse, s.id, step]);
  function action(o: Item) {
    if (o.link) {
      window.open(o.link, '_blank', 'noopener,noreferrer');
      return;
    }
    const n = order.indexOf(ids.indexOf(o.jump ?? ''));
    if (n < 0) say('This slide is hidden or outside the current show.');
    else {
      say('');
      jump(n);
    }
  }
  function finish() {
    timings.current.set(
      s.id,
      Math.max(1, Math.min(3600, Math.round((performance.now() - time.current) / 100) / 10)),
    );
    opt.record?.(timings.current);
  }
  return { action, msg, finish };
}
