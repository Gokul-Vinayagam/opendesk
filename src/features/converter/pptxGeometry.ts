import { attribute, children, descendants } from './xml';

function placeholder(shape: Element) {
  return descendants(shape, 'ph')[0];
}
const index = (ph: Element) => attribute(ph, 'idx') || '0';
const role = (ph: Element) => attribute(ph, 'type') || 'obj';
const masterRole = (type: string) => {
  if (type === 'ctrTitle') return 'title';
  return ['subTitle', 'obj', 'chart', 'tbl', 'clipArt', 'dgm', 'media', 'pic'].includes(type)
    ? 'body'
    : type;
};
function match(doc: Document | undefined, ph: Element, master: boolean) {
  if (!doc) return;
  const tree = descendants(doc, 'spTree')[0];
  if (!tree) return;
  const candidates = Array.from(tree.children).filter(
    (s) => ['sp', 'pic', 'graphicFrame'].includes(s.localName) && placeholder(s),
  );
  // A slide references a layout by index. A layout references a master by type.
  const matches = candidates.filter((s) =>
    master ? role(placeholder(s)) === masterRole(role(ph)) : index(placeholder(s)) === index(ph),
  );
  if (matches.length === 1) return matches[0];
  const exact = matches.filter((s) =>
    master ? index(placeholder(s)) === index(ph) : role(placeholder(s)) === role(ph),
  );
  if (exact.length === 1) return exact[0];
}
function transform(shape?: Element) {
  if (!shape) return;
  const props = children(shape, 'spPr')[0] ?? shape;
  return children(props, 'xfrm')[0];
}
export function geometry(
  shape: Element,
  layout: Document | undefined,
  getMaster: () => Document | undefined,
) {
  const own = transform(shape);
  if (own && children(own, 'off').length && children(own, 'ext').length) return own;
  const ph = placeholder(shape);
  if (!ph) return own;
  const parent = match(layout, ph, false);
  const inherited = transform(parent);
  const chain = [own, inherited];
  if (!chain.some((t) => t && children(t, 'off').length) && !parent && layout) return own;
  if (!['off', 'ext'].every((tag) => chain.some((t) => t && children(t, tag).length))) {
    const ref = parent ? placeholder(parent) : ph;
    chain.push(transform(match(getMaster(), ref, true)));
  }
  const result = shape.ownerDocument.createElement('xfrm');
  for (const t of chain) {
    if (!t) continue;
    for (const key of ['rot', 'flipH', 'flipV'])
      if (!result.hasAttribute(key) && t.hasAttribute(key))
        result.setAttribute(key, attribute(t, key));
    for (const tag of ['off', 'ext']) {
      const part = children(t, tag)[0];
      if (part && !children(result, tag).length) result.appendChild(part.cloneNode(true));
    }
  }
  return result;
}

// An unfilled template prompt has no slide content. Never skip pictures, fields or artwork.
export function emptyPrompt(shape: Element) {
  if (shape.localName !== 'sp' || !placeholder(shape)) return false;
  const props = children(shape, 'spPr')[0];
  const text = children(shape, 'txBody')[0];
  return (
    !children(shape, 'style').length &&
    (!props ||
      Array.from(props.children).every((el) => ['xfrm', 'noFill'].includes(el.localName))) &&
    (!text ||
      (!descendants(text, 'fld').length &&
        !descendants(text, 't').some((t) => t.textContent) &&
        !descendants(text, 'blip').length))
  );
}

export function textSources(shape: Element, layout?: Document, master?: Document) {
  const ph = placeholder(shape);
  const parent = ph && match(layout, ph, false);
  const ref = parent ? placeholder(parent) : ph;
  const type = ph?.getAttribute('type') || ref?.getAttribute('type') || 'obj';
  return {
    parent,
    base: ref && match(master, ref, true),
    type,
    style: ref ? masterRole(type) : 'other',
  };
}
