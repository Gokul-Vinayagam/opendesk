import UTIF from 'utif';
import { encodeImage, imageSize } from './imageCore';
import { type Options, type Format, type Result } from './types';
self.onmessage = async ({
  data,
}: MessageEvent<{ blob: Blob; source: Format; target: Format; options: Options }>) => {
  try {
    const outputs: Result['outputs'] = [];
    if (data.source === 'tiff') {
      const bytes = await data.blob.arrayBuffer(),
        pages = UTIF.decode(bytes);
      if (!pages.length || pages.length > 50) throw new Error('TIFF must contain 1–50 images.');
      for (const [index, p] of pages.entries()) {
        self.postMessage({ progress: `Decoding TIFF image ${index + 1} of ${pages.length}` });
        const w = Number((p.t256 as number[] | undefined)?.[0]),
          h = Number((p.t257 as number[] | undefined)?.[0]);
        imageSize(w, h, data.options);
        UTIF.decodeImage(bytes, p);
        const rgba = UTIF.toRGBA8(p);
        const bitmap = await createImageBitmap(
          new ImageData(new Uint8ClampedArray(rgba), p.width, p.height),
        );
        try {
          outputs.push({
            name: 'image-' + (index + 1) + '.' + data.target,
            blob: await encodeImage(bitmap, data.target, data.options),
          });
        } finally {
          bitmap.close();
        }
        if (outputs.reduce((n, f) => n + f.blob.size, 0) > 100_000_000)
          throw new Error('Output exceeds the 100 MB batch image limit.');
      }
    } else {
      const bitmap = await createImageBitmap(data.blob);
      try {
        outputs.push({
          name: 'image.' + data.target,
          blob: await encodeImage(bitmap, data.target, data.options),
        });
      } finally {
        bitmap.close();
      }
    }
    self.postMessage({
      result: {
        outputs,
        warnings: [
          'Metadata is not copied. JPEG and BMP flatten transparency; color profiles may be converted by the browser.',
        ],
      },
    });
  } catch (e) {
    self.postMessage({
      error:
        e instanceof Error
          ? e.message
          : 'Cannot decode this image. It may be damaged or unsupported.',
    });
  }
};
