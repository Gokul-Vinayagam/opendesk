import DOMPurify from 'dompurify';
export function safeHtml(html: string): string {
  DOMPurify.addHook('uponSanitizeAttribute', (node, data) => {
    if (
      data.attrName === 'src' &&
      node.nodeName === 'IMG' &&
      !/^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(data.attrValue)
    )
      data.keepAttr = false;
  });
  const cleaned = DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: [
      'style',
      'form',
      'input',
      'button',
      'video',
      'audio',
      'iframe',
      'object',
      'embed',
    ],
    FORBID_ATTR: ['srcset', 'poster', 'background'],
  });
  DOMPurify.removeHook('uponSanitizeAttribute');
  const doc = new DOMParser().parseFromString(cleaned, 'text/html');
  for (const image of doc.querySelectorAll('img')) {
    if (
      !/^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(
        image.getAttribute('src') ?? '',
      )
    )
      image.replaceWith(doc.createTextNode('[External or unsupported image omitted]'));
  }
  for (const el of doc.querySelectorAll<HTMLElement>('[style]')) {
    const source = el.style;
    const allowed = [
      'font-family',
      'font-size',
      'font-weight',
      'font-style',
      'color',
      'background-color',
      'text-align',
      'text-decoration',
      'line-height',
      'margin-left',
      'width',
      'height',
      'border-radius',
    ];
    const safe = allowed
      .map((key) => [key, source.getPropertyValue(key)])
      .filter(([, value]) => value && !/url\(|expression|[<>]/i.test(value));
    el.removeAttribute('style');
    for (const [key, value] of safe) el.style.setProperty(key, value);
  }
  for (const link of doc.querySelectorAll('a'))
    if (!/^(https?:|mailto:|#)/i.test(link.getAttribute('href') ?? ''))
      link.removeAttribute('href');
  return doc.body.innerHTML;
}
