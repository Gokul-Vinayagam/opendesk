export function fitText(
  op: string,
  enabled: boolean | undefined,
  before: number,
  after: number,
  adjusted: boolean,
  streams: string[],
) {
  if (after <= before) return op;
  // Existing horizontal scale and spacing are stateful across text objects.
  const scale = Math.floor((10000 * before) / after) / 100;
  if (
    !enabled ||
    adjusted ||
    scale < 75 ||
    !Number.isFinite(scale) ||
    streams.some((s) => /\b(?:Tz|Tc|Tw)\b/.test(s))
  )
    return;
  return scale + ' Tz\n' + op + '\n100 Tz';
}
