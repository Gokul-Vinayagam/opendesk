import { useEffect, useState, useMemo } from 'react';
import { visibleSlide } from './master';
import { clickSteps, buildCues } from './animation';
import type { Deck } from './model';
import { nextPosition, showOrder } from './show';
export function useShow(deck: Deck, start: number, blocked: boolean) {
  const order = showOrder(deck);
  const [cursor, move] = useState({
    position: Math.max(0, order.indexOf(start)),
    step: 0,
  });
  const { position, step } = cursor;
  const index = order[position] ?? 0;
  const pages = useMemo(() => deck.slides.map((s) => visibleSlide(deck, s)), [deck]);
  const current = pages[index];
  const steps = clickSteps(current);
  const [paused, setPaused] = useState(false);
  const [background, setBackground] = useState(document.hidden);
  const [mediaPlaying, setMediaPlaying] = useState(false);
  const target = nextPosition(order, position, step, steps, !!deck.loop);
  const next = () => {
    if (target) {
      if (target.position !== position) setMediaPlaying(false);
      move(target);
    }
  };
  const previous = () => {
    if (position > 0) setMediaPlaying(false);
    move({ position: Math.max(0, position - 1), step: 0 });
  };
  useEffect(() => {
    const visibility = () => setBackground(document.hidden);
    document.addEventListener('visibilitychange', visibility);
    return () => document.removeEventListener('visibilitychange', visibility);
  }, []);
  const playing = Array.from(buildCues(current).values()).filter((c) => c.step === step);
  const wait = Math.max(
    step === 0 && current.transition !== 'none' ? (current.duration ?? 0.4) : 0,
    ...playing.map((c) => c.end),
  );
  const delay =
    current.advance && target && !blocked && !paused && !mediaPlaying && !background
      ? (current.advance + wait) * 1000
      : 0;
  // Subscribe to the destination values so the presenter's one-second clock cannot restart the timer.
  const destination = target?.position,
    nextStep = target?.step;
  useEffect(() => {
    if (!delay || destination === undefined || nextStep === undefined) return;
    const timer = setTimeout(() => move({ position: destination, step: nextStep }), delay);
    return () => clearTimeout(timer);
  }, [delay, destination, nextStep, position, step]);
  return {
    position,
    step,
    index,
    current,
    order,
    next,
    previous,
    canAdvance: !!target,
    paused,
    setPaused,
    setMediaPlaying,
    jump: (position: number) => {
      setMediaPlaying(false);
      move({ position, step: 0 });
    },
  };
}
