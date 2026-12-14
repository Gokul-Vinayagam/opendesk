import { xmlDocument } from './xml';
export function safeSvg(text: string): string {
  const doc = xmlDocument(text);
  if (doc.documentElement.localName !== 'svg') throw new Error('This is not an SVG image.');
  for (const el of Array.from(doc.getElementsByTagName('*'))) {
    if (
      ['script', 'foreignObject', 'iframe', 'style', 'animate', 'animateTransform', 'set'].includes(
        el.localName,
      )
    )
      throw new Error(
        'SVG contains active, styled or animated content. Export a static, self-contained SVG first.',
      );
    for (const a of Array.from(el.attributes)) {
      if (
        a.name.startsWith('on') ||
        (/href$/.test(a.name) && !/^#|^data:image\/(png|jpeg|webp);base64,/i.test(a.value)) ||
        /url\(\s*['"]?(?!#)/i.test(a.value) ||
        /javascript:/i.test(a.value)
      )
        throw new Error(
          'SVG references external or active content. Only self-contained SVG images are supported.',
        );
    }
  }
  return new XMLSerializer().serializeToString(doc);
}
export async function rasterSvg(text: string, signal: AbortSignal): Promise<Blob> {
  const svg = safeSvg(text),
    url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    signal.throwIfAborted();
    const w = image.naturalWidth || 800,
      h = image.naturalHeight || 600;
    if (w * h > 12_000_000 || w > 8192 || h > 8192)
      throw new Error('SVG dimensions exceed the safe rasterization limit.');
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable.');
    ctx.drawImage(image, 0, 0);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => {
        canvas.width = 0;
        canvas.height = 0;
        if (b) resolve(b);
        else reject(new Error('SVG could not be rasterized.'));
      }, 'image/png'),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
