import { isMedia, mediaExtension, mediaTypes, readMedia } from './media';
import { odpSlides } from '../converter/odp';
import type { Slide as ParsedSlide } from '../converter/slideModel';
import { pptxSlides } from '../converter/pptx';
import { workerRequest } from '../converter/worker';
import { deck, item, slide, readDeck, type Deck } from './model';
export function fromPptx(entries: Record<string, Uint8Array>, name: string): Deck {
  return fromSlides(pptxSlides(entries, true), name);
}
export function fromOdp(entries: Record<string, Uint8Array>, name: string) {
  return fromSlides(odpSlides(entries, true), name);
}
function fromSlides(parsed: ParsedSlide[], name: string): Deck {
  const d = deck(name.replace(/\.(pptx|odp)$/i, ''));
  if (!parsed.length) throw new Error('The presentation has no slides.');
  const { width, height } = parsed[0];
  if (
    width >= 384 &&
    width <= 3840 &&
    height >= 192 &&
    height <= 3840 &&
    parsed.every((p) => p.width === width && p.height === height)
  ) {
    d.widthInches = width / 96;
    if (Math.abs(width * 9 - height * 16) >= 0.01) {
      d.heightInches = height / 96;
      d.restoreFrame = true;
    }
  }

  const pages = parsed.map(() => slide());
  d.slides = parsed.map((p, index) => {
    if (p.unsupported.length)
      throw new Error(
        p.name +
          ' contains unsupported objects: ' +
          [...new Set(p.unsupported)].join(', ') +
          '. The original is unchanged.',
      );
    if (!Number.isFinite(p.width) || !Number.isFinite(p.height) || p.width < 1 || p.height < 1)
      throw new Error('Invalid slide dimensions.');
    const scale = Math.min(1280 / p.width, 720 / p.height),
      dx = (1280 - p.width * scale) / 2,
      dy = (720 - p.height * scale) / 2;
    return {
      ...pages[index],
      name: p.name,
      transition: p.transition ?? 'none',
      duration: p.duration,
      advance: p.advance,
      noClick: p.noClick,
      hidden: p.hidden,
      background: p.background ?? '#ffffff',
      notes: p.notes ?? '',
      items: p.items.map((o) => {
        const x = dx + o.x * scale,
          y = dy + o.y * scale;
        const w = o.width * scale,
          h = o.height * scale;
        // Absorb rounding from inches and EMUs, without hiding out-of-bounds content.
        return {
          ...item(o.kind),
          animation: o.animation,
          x,
          y,
          width: w + x > 1280 && w + x < 1280.01 ? 1280 - x : w,
          height: h + y > 720 && h + y < 720.01 ? 720 - y : h,
          text: o.text ?? '',
          runs: o.runs?.map((run) => ({
            ...run,
            ...(run.spacing
              ? {
                  spacing: Math.max(
                    -10,
                    Math.min(100, Math.round(run.spacing * scale * 100) / 100),
                  ),
                }
              : {}),
            size: run.size ? Math.max(8, Math.min(144, run.size * scale)) : undefined,
          })),
          src: o.src ?? '',
          crop: o.crop,
          flipH: o.flipH,
          flipV: o.flipV,
          ...(o.poster ? { poster: o.poster } : {}),
          fill: o.fill && o.fill !== 'transparent' ? o.fill : (p.background ?? '#ffffff'),
          color: o.color ?? '#202824',
          fontSize: Math.min(144, Math.max(8, (o.fontSize ?? 24) * scale)),
          bold: o.bold ?? false,
          face: o.face,
          italic: o.italic,
          underline: o.underline,
          strike: o.strike,
          tracking:
            o.tracking === undefined ? undefined : Math.max(-2, Math.min(16, o.tracking * scale)),
          link: o.link,
          shape: o.shape,
          leading: o.leading,
          jump: o.targetIndex === undefined ? undefined : pages[o.targetIndex]?.id,
          vertical: o.vertical,
          transparent: o.kind === 'text' && o.fill === 'transparent',
          align: o.align ?? 'left',
          rotation: o.rotation ?? 0,
          ...(o.rows ? { rows: o.rows, chartKind: o.chartKind } : {}),
        };
      }),
    };
  });
  return readDeck(JSON.stringify(d));
}
export async function importPresentation(
  file: File,
  signal: AbortSignal,
  report?: (text: string) => void,
  onPackage?: (entries: Record<string, Uint8Array>) => void,
) {
  if (file.size > 30_000_000) throw new Error('Presentation import is limited to 30 MB.');
  if (/\.ppt$/i.test(file.name)) {
    report?.('Recovering text from the legacy presentation…');
    return workerRequest<Deck>(
      () => new Worker(new URL('./desk/legacy.worker.ts', import.meta.url), { type: 'module' }),
      { bytes: await file.arrayBuffer(), name: file.name },
      signal,
      () => {},
    );
  }
  if (/\.openslides$/i.test(file.name)) {
    const d = readDeck(await file.text());
    signal.throwIfAborted();
    return { ...d, id: crypto.randomUUID() };
  }
  if (!/\.(pptx|odp)$/i.test(file.name))
    throw new Error('Open a PPTX, ODP or OpenDesk presentation.');
  const entries = await workerRequest<Record<string, Uint8Array>>(
    () => new Worker(new URL('./import.worker.ts', import.meta.url), { type: 'module' }),
    await file.arrayBuffer(),
    signal,
    () => {},
  );
  signal.throwIfAborted();
  if (/\.pptx$/i.test(file.name)) onPackage?.(entries);
  const parsed = /\.odp$/i.test(file.name)
    ? fromOdp(entries, file.name)
    : fromPptx(entries, file.name);
  const media = parsed.slides.flatMap((s) => s.items.filter(isMedia));
  for (const [i, object] of media.entries()) {
    report?.(`Checking embedded media ${i + 1} of ${media.length}…`);
    signal.throwIfAborted();
    const ext = mediaExtension(object.src)!;
    const binary = atob(object.src.split(',')[1]);
    const bytes = new Uint8Array(binary.length);
    for (let j = 0; j < binary.length; j++) bytes[j] = binary.charCodeAt(j);
    const checked = await readMedia(
      new File([bytes], `embedded.${ext}`, { type: mediaTypes[ext] }),
      signal,
      object.src,
    );
    if (!object.poster && checked.poster) object.poster = checked.poster;
  }
  return readDeck(JSON.stringify(parsed));
}
