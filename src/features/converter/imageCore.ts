import { mime, type Format, type Options } from './types';
export function imageSize(width: number, height: number, o: Options) {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 1 ||
    height < 1 ||
    width * height > 24_000_000 ||
    width > 16384 ||
    height > 16384
  )
    throw new Error('Image exceeds the 24-megapixel / 16,384-pixel input limit.');
  let w = o.width || width,
    h = o.height || height;
  if (o.aspect) {
    const scale =
      o.width && o.height
        ? Math.min(w / width, h / height)
        : o.width
          ? w / width
          : o.height
            ? h / height
            : 1;
    w = width * scale;
    h = height * scale;
  }
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  if (w * h > 12_000_000 || w > 8192 || h > 8192)
    throw new Error(
      'Output exceeds the 12-megapixel / 8,192-pixel limit. Choose smaller dimensions.',
    );
  return { width: w, height: h };
}
export function bmp(data: Uint8ClampedArray, width: number, height: number): ArrayBuffer {
  const stride = Math.ceil((width * 3) / 4) * 4;
  const buffer = new ArrayBuffer(54 + stride * height);
  const view = new DataView(buffer);
  view.setUint16(0, 0x4d42, true);
  view.setUint32(2, buffer.byteLength, true);
  view.setUint32(10, 54, true);
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(34, stride * height, true);
  const bytes = new Uint8Array(buffer);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const src = (y * width + x) * 4,
        dst = 54 + (height - y - 1) * stride + x * 3;
      bytes[dst] = data[src + 2];
      bytes[dst + 1] = data[src + 1];
      bytes[dst + 2] = data[src];
    }
  return buffer;
}
export async function encodeImage(bitmap: ImageBitmap, format: Format, o: Options) {
  const size = imageSize(bitmap.width, bitmap.height, o);
  const canvas = new OffscreenCanvas(size.width, size.height),
    ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image conversion is unavailable in this browser.');
  if (format === 'jpg' || format === 'bmp') {
    ctx.fillStyle = o.background;
    ctx.fillRect(0, 0, size.width, size.height);
  }
  ctx.drawImage(bitmap, 0, 0, size.width, size.height);
  let blob: Blob;
  if (format === 'bmp')
    blob = new Blob(
      [bmp(ctx.getImageData(0, 0, size.width, size.height).data, size.width, size.height)],
      { type: mime.bmp },
    );
  else blob = await canvas.convertToBlob({ type: mime[format], quality: o.quality });
  if (blob.type !== mime[format])
    throw new Error('This browser cannot encode ' + format.toUpperCase() + '. Choose PNG or JPEG.');
  canvas.width = 0;
  canvas.height = 0;
  return blob;
}
