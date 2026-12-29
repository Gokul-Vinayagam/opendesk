// Keep point counts constant for linear clipping between successive radial sweeps.
export function wheelFrames(spokes: number): Keyframe[] {
  const arc = (2 * Math.PI) / spokes;
  const steps = 32 / spokes;
  return Array.from({ length: 17 }, (_, i) => {
    const points: string[] = [];
    for (let k = 0; k < spokes; k++) {
      points.push('50% 50%');
      for (let j = 0; j <= steps; j++) {
        const angle = arc * (k + (i / 16) * (j / steps));
        points.push(
          (50 + 75 * Math.sin(angle)).toFixed(2) +
            '% ' +
            (50 - 75 * Math.cos(angle)).toFixed(2) +
            '%',
        );
      }
      points.push('50% 50%');
    }
    return { clipPath: 'polygon(' + points.join(',') + ')', offset: i / 16 };
  });
}
