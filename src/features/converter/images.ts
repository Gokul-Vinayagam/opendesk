import { type Format, type Options, type Result } from './types';
import { workerRequest } from './worker';
import { rasterSvg } from './svg';
export async function imagesToPdf(
  images: Blob[],
  signal: AbortSignal,
  progress: (s: string) => void,
) {
  return workerRequest<Blob>(
    () => new Worker(new URL('./imagePdf.worker.ts', import.meta.url), { type: 'module' }),
    { images },
    signal,
    progress,
  );
}
export async function convertImage(
  file: Blob,
  source: Format,
  target: Format,
  options: Options,
  signal: AbortSignal,
  progress: (s: string) => void,
): Promise<Result> {
  if (source === 'png' || source === 'webp') {
    const header = new TextDecoder('latin1').decode(await file.slice(0, 100000).arrayBuffer());
    if (header.includes('acTL') || header.includes('ANIM'))
      throw new Error(
        'Animated images are not converted because frames would be lost. Use a static source.',
      );
  }
  const blob = source === 'svg' ? await rasterSvg(await file.text(), signal) : file;
  const result = await workerRequest<Result>(
    () => new Worker(new URL('./image.worker.ts', import.meta.url), { type: 'module' }),
    {
      blob,
      source: source === 'svg' ? 'png' : source,
      target: target === 'pdf' ? 'png' : target,
      options,
    },
    signal,
    progress,
  );
  if (target === 'pdf')
    return {
      outputs: [
        {
          name: 'images.pdf',
          blob: await imagesToPdf(
            result.outputs.map((o) => o.blob),
            signal,
            progress,
          ),
        },
      ],
      warnings: result.warnings,
    };
  return result;
}
