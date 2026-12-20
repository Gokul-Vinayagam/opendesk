import { isMedia, mediaExtension, mediaTypes, readMedia } from './media';
import { pptxSlides } from '../converter/pptx';
import { workerRequest } from '../converter/worker';
import { deck, item, slide, readDeck, type Deck } from './model';
export function fromPptx(entries: Record<string, Uint8Array>, name: string): Deck {
  const parsed = pptxSlides(entries, true),
    d = deck(name.replace(/\.pptx$/i, ''));
  if (!parsed.length) throw new Error('The presentation has no slides.');
  d.slides = parsed.map((p) => {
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
      ...slide(),
      name: p.name,
      background: p.background ?? '#ffffff',
      notes: p.notes ?? '',
      items: p.items.map((o) => ({
        ...item(o.kind),
        x: dx + o.x * scale,
        y: dy + o.y * scale,
        width: o.width * scale,
        height: o.height * scale,
        text: o.text ?? '',
        src: o.src ?? '',
        ...(o.poster ? { poster: o.poster } : {}),
        fill: o.fill && o.fill !== 'transparent' ? o.fill : (p.background ?? '#ffffff'),
        color: o.color ?? '#202824',
        fontSize: Math.min(144, Math.max(8, (o.fontSize ?? 24) * scale)),
        bold: o.bold ?? false,
        align: o.align ?? 'left',
        rotation: o.rotation ?? 0,
        ...(o.rows ? { rows: o.rows, chartKind: o.chartKind } : {}),
      })),
    };
  });
  return readDeck(JSON.stringify(d));
}
export async function importPresentation(
  file: File,
  signal: AbortSignal,
  report?: (text: string) => void,
) {
  if (file.size > 30_000_000) throw new Error('Presentation import is limited to 30 MB.');
  if (/\.openslides$/i.test(file.name)) {
    const d = readDeck(await file.text());
    signal.throwIfAborted();
    return { ...d, id: crypto.randomUUID() };
  }
  if (!/\.pptx$/i.test(file.name)) throw new Error('Open a PPTX or OpenDesk presentation.');
  const entries = await workerRequest<Record<string, Uint8Array>>(
    () => new Worker(new URL('./import.worker.ts', import.meta.url), { type: 'module' }),
    await file.arrayBuffer(),
    signal,
    () => {},
  );
  signal.throwIfAborted();
  const parsed = fromPptx(entries, file.name);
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
