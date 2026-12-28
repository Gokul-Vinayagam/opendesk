export interface Caption {
  start: number;
  end: number;
  text: string;
}
function seconds(raw: string) {
  if (!/^(?:\d{2,}:)?[0-5]\d:[0-5]\d\.\d{3}$/.test(raw))
    throw new Error('Caption times must use hh:mm:ss.mmm or mm:ss.mmm.');
  return raw.split(':').reduce((n, p) => n * 60 + Number(p), 0);
}
export function validateCaptions(value: unknown): asserts value is Caption[] {
  if (!Array.isArray(value) || value.length > 1000)
    throw new Error('Captions support up to 1,000 cues.');
  let total = 0;
  for (const c of value) {
    if (
      !c ||
      typeof c !== 'object' ||
      !Number.isFinite(c.start) ||
      !Number.isFinite(c.end) ||
      c.start < 0 ||
      c.end <= c.start ||
      c.end > 36000 ||
      typeof c.text !== 'string' ||
      c.text.length > 2000 ||
      /[<>]/.test(c.text) ||
      c.text.includes(String.fromCharCode(0))
    )
      throw new Error('Captions require plain text and valid start/end times below 10 hours.');
    total += c.text.length;
  }
  if (total > 200000) throw new Error('Caption text exceeds 200 KB.');
}
export function parseVtt(text: string): Caption[] {
  if (text.length > 200000) throw new Error('Caption file exceeds 200 KB.');
  const blocks = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .trim()
    .split(/\n\s*\n/);
  if (blocks.shift() !== 'WEBVTT')
    throw new Error('Choose a plain-text WebVTT file beginning with WEBVTT.');
  const cues = blocks
    .filter((b) => !/^NOTE(?:\s|$)/.test(b))
    .map((b) => {
      const lines = b.split('\n');
      if (!lines[0].includes('-->')) lines.shift();
      const match = lines.shift()?.match(/^(\S+) --> (\S+)$/);
      if (!match || !lines.length)
        throw new Error(
          'Only plain-text WebVTT cues are supported; cue styles and positioning are not imported.',
        );
      return { start: seconds(match[1]), end: seconds(match[2]), text: lines.join('\n') };
    });
  validateCaptions(cues);
  return cues;
}
