import type { Processing } from './types';
self.onmessage = async ({
  data,
}: MessageEvent<{ blob: Blob; settings: Processing; maxPixels?: number }>) => {
  try {
    const image = await createImageBitmap(data.blob);
    const scale = Math.min(
      1,
      Math.sqrt((data.maxPixels ?? 12_000_000) / (image.width * image.height)),
    );
    const w = Math.max(1, Math.round(image.width * scale));
    const h = Math.max(1, Math.round(image.height * scale));
    const angle = ((data.settings.rotation % 360) + 360) % 360;
    const canvas = new OffscreenCanvas(angle % 180 ? h : w, angle % 180 ? w : h);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is unavailable in this browser.');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((angle * Math.PI) / 180);
    ctx.drawImage(image, -w / 2, -h / 2, w, h);
    image.close();
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const original = data.settings.denoise ? new Uint8ClampedArray(pixels.data) : pixels.data;
    for (let y = 0; y < canvas.height; y++)
      for (let x = 0; x < canvas.width; x++) {
        const i = (y * canvas.width + x) * 4;
        for (let c = 0; c < 3; c++) {
          let value = original[i + c];
          if (data.settings.denoise && x && y && x < canvas.width - 1 && y < canvas.height - 1) {
            const values: number[] = [];
            for (let dy = -1; dy <= 1; dy++)
              for (let dx = -1; dx <= 1; dx++)
                values.push(original[((y + dy) * canvas.width + x + dx) * 4 + c]);
            values.sort((a, b) => a - b);
            value = values[4];
          }
          pixels.data[i + c] = (value - 128) * data.settings.contrast + 128;
        }
        if (data.settings.threshold) {
          const grey =
            0.299 * pixels.data[i] + 0.587 * pixels.data[i + 1] + 0.114 * pixels.data[i + 2];
          pixels.data[i] =
            pixels.data[i + 1] =
            pixels.data[i + 2] =
              grey >= data.settings.threshold ? 255 : 0;
        }
      }
    ctx.putImageData(pixels, 0, 0);
    self.postMessage({
      blob: await canvas.convertToBlob({ type: 'image/png' }),
      width: canvas.width,
      height: canvas.height,
    });
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : 'Image processing failed.',
    });
  }
};
