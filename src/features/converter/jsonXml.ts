import { xmlDocument, escapeXml } from './xml';
interface XmlNode {
  name: string;
  attrs: Record<string, string>;
  children: (XmlNode | string)[];
}
function xmlNode(el: Element): XmlNode {
  return {
    name: el.tagName,
    attrs: Object.fromEntries(Array.from(el.attributes).map((a) => [a.name, a.value])),
    children: Array.from(el.childNodes)
      .filter((n) => n.nodeType === 1 || n.nodeType === 3 || n.nodeType === 4)
      .map((n) => (n.nodeType === 1 ? xmlNode(n as Element) : (n.textContent ?? ''))),
  };
}
export function xmlJson(text: string) {
  return JSON.stringify(
    { opendeskXml: 1, root: xmlNode(xmlDocument(text).documentElement) },
    null,
    2,
  );
}
export function jsonXml(text: string) {
  const data = JSON.parse(text) as unknown;
  let count = 0;
  const walk = (value: unknown, depth = 0): string => {
    if (++count > 200000 || depth > 60)
      throw new Error('JSON exceeds the safe conversion depth or size.');
    if (value === null) return '<value type="null"/>';
    if (Array.isArray(value))
      return '<value type="array">' + value.map((v) => walk(v, depth + 1)).join('') + '</value>';
    if (typeof value === 'object')
      return (
        '<value type="object">' +
        Object.entries(value)
          .map(([k, v]) => '<entry key="' + escapeXml(k) + '">' + walk(v, depth + 1) + '</entry>')
          .join('') +
        '</value>'
      );
    return '<value type="' + typeof value + '">' + escapeXml(String(value)) + '</value>';
  };
  if (data && typeof data === 'object' && 'opendeskXml' in data) {
    const d = data as { opendeskXml: number; root: XmlNode };
    const render = (n: XmlNode, depth = 0): string => {
      if (++count > 200000 || depth > 60 || !/^[a-z_][\w.:-]*$/i.test(n.name))
        throw new Error('Invalid OpenDesk XML JSON schema.');
      return (
        '<' +
        n.name +
        Object.entries(n.attrs)
          .map(([k, v]) => {
            if (!/^[a-z_][\w.:-]*$/i.test(k)) throw new Error('Invalid XML attribute.');
            return ' ' + k + '="' + escapeXml(v) + '"';
          })
          .join('') +
        '>' +
        n.children
          .map((c) => (typeof c === 'string' ? escapeXml(c) : render(c, depth + 1)))
          .join('') +
        '</' +
        n.name +
        '>'
      );
    };
    const xml = '<?xml version="1.0" encoding="UTF-8"?>' + render(d.root);
    xmlDocument(xml);
    return xml;
  }
  return '<?xml version="1.0" encoding="UTF-8"?>' + walk(data);
}
