import { it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import { unzipSync, strFromU8 } from 'fflate';
import { deck, item, readDeck, saveDeck } from '../src/features/slides/model';
import { getFile } from '../src/lib/storage';
import { pptxExport } from '../src/features/slides/pptxExport';
import { fromPptx } from '../src/features/slides/import';
import {
  animationSequence,
  reorderAnimation,
  activeObject,
} from '../src/features/slides/animation';
it.each([
  ['audio', 'wav', 'audio/wav', 'slide-tone'],
  ['video', 'mp4', 'video/mp4', 'slide-video'],
] as const)(
  'preserves and exports embedded %s bytes without external references',
  async (kind, ext, mime, name) => {
    const bytes = await readFile(`fixtures/${name}.${ext}`);
    const d = deck();
    d.slides[0].items = [
      { ...item(kind), src: `data:${mime};base64,${bytes.toString('base64')}`, text: name },
    ];
    d.slides[0].notes = 'Keep these notes';
    const original = JSON.stringify(d);
    await saveDeck(d);
    expect(readDeck(await (await getFile(d.id))!.blob.text())).toEqual(d);
    const zip = unzipSync(new Uint8Array(await pptxExport(d)));
    const path = Object.keys(zip).find((k) => k.startsWith('ppt/media/') && k.endsWith('.' + ext))!;
    expect(Buffer.from(zip[path])).toEqual(bytes);
    expect(strFromU8(zip['ppt/slides/_rels/slide1.xml.rels'])).not.toContain(
      'TargetMode="External"',
    );
    expect(JSON.stringify(d)).toBe(original);
    const restored = fromPptx(zip, 'Media.pptx');
    expect(restored.slides[0].items[0]).toMatchObject({
      kind,
      src: d.slides[0].items[0].src,
      text: name,
    });
    const roundtrip = unzipSync(new Uint8Array(await pptxExport(restored)));
    const embedded = Object.keys(roundtrip).find(
      (k) => k.startsWith('ppt/media/') && k.endsWith('.' + ext),
    )!;
    expect(Buffer.from(roundtrip[embedded])).toEqual(bytes);
    expect(fromPptx(roundtrip, 'Again.pptx').slides[0].notes).toBe(d.slides[0].notes);
    const { pptxSlides } = await import('../src/features/converter/pptx');
    expect(pptxSlides(zip)[0].unsupported.join(' ')).toContain('embedded media');
  },
);
it('refuses remote, oversized and unsafe media/poster sources', () => {
  const d = deck();
  const o = { ...item('video'), src: 'https://example.com/track.mp4' };
  d.slides[0].items = [o];
  expect(() => readDeck(JSON.stringify(d))).toThrow('embedded');
  o.src = 'data:video/mp4;base64,' + 'A'.repeat(10_700_001);
  expect(() => readDeck(JSON.stringify(d))).toThrow('8 MB');
  o.src = 'data:video/mp4;base64,AAAA';
  expect(() =>
    readDeck(
      JSON.stringify({
        ...d,
        slides: [
          {
            ...d.slides[0],
            items: [{ ...o, poster: 'data:image/svg+xml,<svg onload="alert(1)"/>' }],
          },
        ],
      }),
    ),
  ).toThrow('poster');
});
it('changes animation sequence independently of stacking and persists order', () => {
  const d = deck();
  d.slides[0].items = ['First', 'Second'].map((text) => ({
    ...item(),
    text,
    animation: { effect: 'fade', trigger: 'click', delay: 0, duration: 1 },
  }));
  const s = reorderAnimation(d.slides[0], d.slides[0].items[1].id, -1);
  expect(s.items.map((o) => o.text)).toEqual(['First', 'Second']);
  expect(animationSequence(s).map((o) => o.text)).toEqual(['Second', 'First']);
  expect(activeObject(s, 0, 1)).toBe(false);
  expect(activeObject(s, 1, 1)).toBe(true);
  expect(readDeck(JSON.stringify({ ...d, slides: [s] })).slides[0]).toEqual(s);
  expect(animationSequence(d.slides[0]).map((o) => o.text)).toEqual(['First', 'Second']);
});
it('bounds undo memory for media-heavy projects while retaining a recovery revision', async () => {
  const { boundedHistory } = await import('../src/features/slides/history');
  const d = deck();
  d.slides[0].items = [{ ...item('audio'), src: 'a'.repeat(10_000_000) }];
  expect(boundedHistory(Array(20).fill(d))).toHaveLength(3);
  expect(boundedHistory(Array(25).fill(deck()))).toHaveLength(20);
});

it('refuses linked, missing and oversized PPTX media without fetching external resources', async () => {
  const { strToU8 } = await import('fflate');
  const d = deck();
  d.slides[0].items = [
    {
      ...item('audio'),
      src:
        'data:audio/wav;base64,' + (await readFile('fixtures/slide-tone.wav')).toString('base64'),
    },
  ];
  const zip = unzipSync(new Uint8Array(await pptxExport(d))),
    media = Object.keys(zip).find((k) => k.endsWith('.wav'))!;
  const missing = { ...zip };
  delete missing[media];
  expect(() => fromPptx(missing, 'Missing.pptx')).toThrow('missing');
  expect(() => fromPptx({ ...zip, [media]: new Uint8Array(8_000_001) }, 'Large.pptx')).toThrow(
    '8 MB',
  );
  const rel = 'ppt/slides/_rels/slide1.xml.rels';
  const external = {
    ...zip,
    [rel]: strToU8(
      strFromU8(zip[rel]).replace(
        /Target="[^"]+\.wav"/g,
        'Target="https://example.com/tracker.wav" TargetMode="External"',
      ),
    ),
  };
  expect(() => fromPptx(external, 'Linked.pptx')).toThrow('external');
});
