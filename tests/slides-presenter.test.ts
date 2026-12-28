import { it, expect } from 'vitest';
import { parseVtt, validateCaptions } from '../src/features/slides/captions';
import { readInk, hitsStroke, inkCopy, type Stroke } from '../src/features/slides/ink';
import { deck, readDeck } from '../src/features/slides/model';
import { pptxExport } from '../src/features/slides/pptxExport';
import { unzipSync, strFromU8 } from 'fflate';
const stroke: Stroke = {
  color: '#ff0000',
  width: 4,
  points: [
    { x: 10, y: 20 },
    { x: 110, y: 20 },
  ],
};
it('reads Unicode captions with valid timing and refuses malformed or active markup', () => {
  expect(parseVtt('WEBVTT\n\n00:01.000 --> 00:02.500\nதமிழ் café')).toEqual([
    { start: 1, end: 2.5, text: 'தமிழ் café' },
  ]);
  expect(() => parseVtt('WEBVTT\n\n00:02.000 --> 00:01.000\nWrong')).toThrow('times');
  expect(() => parseVtt('WEBVTT\n\n00:01.000 --> 00:02.000\n<script>bad</script>')).toThrow(
    'plain text',
  );
  expect(() => validateCaptions([{ start: 0, end: Infinity, text: 'bad' }])).toThrow();
});
it('preserves captions and transcripts in native projects and PPTX notes', async () => {
  const { readFile } = await import('node:fs/promises');
  const { item } = await import('../src/features/slides/model');
  const d = deck();
  d.slides[0].items = [
    {
      ...item('video'),
      text: 'Example',
      src:
        'data:video/mp4;base64,' + (await readFile('fixtures/slide-video.mp4')).toString('base64'),
      transcript: 'Local transcript',
      captions: [{ start: 0, end: 1, text: 'Tamil தமிழ்' }],
      captionLanguage: 'ta',
    },
  ];
  expect(readDeck(JSON.stringify(d))).toEqual(d);
  const zip = unzipSync(new Uint8Array(await pptxExport(d)));
  expect(strFromU8(zip['ppt/notesSlides/notesSlide1.xml'])).toContain('Local transcript');
  expect(strFromU8(zip['ppt/notesSlides/notesSlide1.xml'])).toContain('Tamil தமிழ்');
});
it('validates bounded ink drafts and erases intersected segments', () => {
  expect(readInk(JSON.stringify({ s: [stroke] }))).toEqual({ s: [stroke] });
  expect(hitsStroke(stroke, { x: 60, y: 24 })).toBe(true);
  expect(hitsStroke(stroke, { x: 60, y: 100 })).toBe(false);
  expect(() => readInk(JSON.stringify({ s: [{ ...stroke, points: [{ x: -1, y: 20 }] }] }))).toThrow(
    'Invalid',
  );
  expect(() => readInk(JSON.stringify({ s: Array(501).fill(stroke) }))).toThrow('many');
});
it('saves ink as a separate native copy and preserves the source deck', () => {
  const d = deck(),
    original = JSON.stringify(d);
  const copy = inkCopy(d, { [d.slides[0].id]: [stroke] }, () => 'data:image/png;base64,AAAA');
  expect(copy.id).not.toBe(d.id);
  expect(copy.slides[0].items.at(-1)).toMatchObject({
    kind: 'image',
    text: 'Presentation ink',
    width: 1280,
    height: 720,
  });
  expect(JSON.stringify(d)).toBe(original);
});
