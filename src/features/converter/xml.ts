export const escapeXml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
export function xmlDocument(text: string) {
  if (/<!DOCTYPE|<!ENTITY/i.test(text))
    throw new Error('XML with DTDs or entity declarations is not supported.');
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror') || !doc.documentElement)
    throw new Error('This XML document is malformed.');
  return doc;
}
export const children = (el: Element, name: string) =>
  Array.from(el.children).filter((n) => n.localName === name);
export const descendants = (el: Element | Document, name: string) =>
  Array.from(el.getElementsByTagNameNS('*', name));
export const attribute = (el: Element, name: string) =>
  Array.from(el.attributes).find((a) => a.localName === name)?.value ?? '';
