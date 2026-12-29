import { pptxSlides } from './pptx';
import { odpSlides } from './odp';
import { type Slide } from './slideModel';
import { workerRequest } from './worker';
import { imagesToPdf } from './images';
import { type Format, type Options, type Result, textBlob } from './types';
export async function drawSlide(slide: Slide, signal: AbortSignal): Promise<Blob> {
  if (
    !Number.isFinite(slide.width) ||
    !Number.isFinite(slide.height) ||
    slide.width < 1 ||
    slide.height < 1 ||
    slide.width * slide.height > 12_000_000 ||
    slide.width > 8192 ||
    slide.height > 8192
  )
    throw new Error('Slide dimensions exceed the safe rendering limit.');
  if (slide.unsupported.length)
    throw new Error(
      slide.name +
        ' contains unsupported content: ' +
        [...new Set(slide.unsupported)].join(', ') +
        '. Use TXT/JSON extraction or export PDF in the source editor.',
    );
  const canvas = document.createElement('canvas');
  canvas.width = slide.width;
  canvas.height = slide.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable.');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  try {
    for (const item of slide.items) {
      signal.throwIfAborted();
      if (
        ![item.x, item.y, item.width, item.height].every(Number.isFinite) ||
        item.width <= 0 ||
        item.height <= 0
      )
        throw new Error('A slide object has invalid geometry.');
      if (item.kind === 'image') {
        const img = new Image();
        img.src = item.src ?? '';
        await img.decode();
        ctx.save();
        ctx.translate(
          item.flipH ? 2 * item.x + item.width : 0,
          item.flipV ? 2 * item.y + item.height : 0,
        );
        ctx.scale(item.flipH ? -1 : 1, item.flipV ? -1 : 1);
        if (item.crop) {
          const { l, t, r, b } = item.crop,
            w = img.naturalWidth / 100000,
            h = img.naturalHeight / 100000;
          ctx.drawImage(
            img,
            l * w,
            t * h,
            (100000 - l - r) * w,
            (100000 - t - b) * h,
            item.x,
            item.y,
            item.width,
            item.height,
          );
        } else ctx.drawImage(img, item.x, item.y, item.width, item.height);
        ctx.restore();
        continue;
      }
      ctx.fillStyle = item.fill || 'transparent';
      if (item.kind === 'ellipse') {
        ctx.beginPath();
        ctx.ellipse(
          item.x + item.width / 2,
          item.y + item.height / 2,
          item.width / 2,
          item.height / 2,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      } else ctx.fillRect(item.x, item.y, item.width, item.height);
      if (item.kind === 'text') {
        const size = item.fontSize || 24;
        ctx.font = size + 'px Arial';
        ctx.fillStyle = item.color || '#202824';
        const lines: string[] = [];
        for (const paragraph of (item.text ?? '').split('\n')) {
          let line = '';
          for (const word of paragraph.split(/\s+/)) {
            if (ctx.measureText(word).width > item.width)
              throw new Error(
                'A long word does not fit its slide text box. Export PDF from the original editor.',
              );
            if (line && ctx.measureText(line + ' ' + word).width > item.width) {
              lines.push(line);
              line = word;
            } else line += (line ? ' ' : '') + word;
          }
          lines.push(line);
        }
        if (lines.length * size * 1.2 > item.height + size * 0.2)
          throw new Error(
            'Text overflows a slide text box under simplified layout. Export PDF from the source editor to avoid clipping.',
          );
        lines.forEach((line, i) => ctx.fillText(line, item.x, item.y + size + i * size * 1.2));
      }
    }
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Slide rendering failed.'))),
        'image/png',
      ),
    );
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
export async function convertPresentation(
  file: File,
  source: Format,
  target: Format,
  options: Options,
  signal: AbortSignal,
  progress: (s: string) => void,
): Promise<Result> {
  const entries = await workerRequest<Record<string, Uint8Array>>(
    () => new Worker(new URL('./archive.worker.ts', import.meta.url), { type: 'module' }),
    { mode: 'unpack', data: await file.arrayBuffer() },
    signal,
    progress,
  );
  const slides = source === 'pptx' ? pptxSlides(entries) : odpSlides(entries);
  if (!slides.length || slides.length > 100)
    throw new Error('Presentation conversion supports 1–100 slides.');
  const warnings = [
    'Simplified presentation conversion: master decorations, exact fonts/themes, effects, transitions, animations and speaker notes are not transferred. TXT/JSON are extraction outputs.',
  ];
  if (target === 'txt')
    return {
      outputs: [
        {
          name: 'slides.txt',
          blob: textBlob(slides.map((s) => s.name + '\n' + s.text).join('\n\n'), 'txt'),
        },
      ],
      warnings,
    };
  if (target === 'json')
    return {
      outputs: [
        {
          name: 'slides.json',
          blob: textBlob(JSON.stringify({ opendeskSlides: 1, slides }, null, 2), 'json'),
        },
      ],
      warnings,
    };
  if (!options.simplified)
    throw new Error(
      'Enable “Allow simplified slide layout” after reviewing the compatibility note, or choose TXT/JSON.',
    );
  const outputs: Result['outputs'] = [];
  for (const [i, slide] of slides.entries()) {
    progress(`Rendering slide ${i + 1} of ${slides.length}`);
    const png = await drawSlide(slide, signal);
    let blob = png;
    if (target === 'jpg') {
      const result = await workerRequest<Result>(
        () => new Worker(new URL('./image.worker.ts', import.meta.url), { type: 'module' }),
        { blob: png, source: 'png', target: 'jpg', options },
        signal,
        progress,
      );
      blob = result.outputs[0].blob;
    }
    outputs.push({ name: 'slide-' + (i + 1) + '.' + (target === 'pdf' ? 'png' : target), blob });
    if (outputs.reduce((n, o) => n + o.blob.size, 0) > 100_000_000)
      throw new Error('Presentation output exceeds 100 MB.');
  }
  return target === 'pdf'
    ? {
        outputs: [
          {
            name: 'slides.pdf',
            blob: await imagesToPdf(
              outputs.map((o) => o.blob),
              signal,
              progress,
            ),
          },
        ],
        warnings,
      }
    : { outputs, warnings };
}
