import { listLabels } from './listLabels';
import { children, descendants } from './xml';
export interface Run {
  text: string;
  highlight?: string;
  spacing?: number;
  baseline?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  face?: string;
  color?: string;
  size?: number;
}
function parts(p: Element, label: string) {
  const values = Array.from(p.children)
    .map((el) => ({
      text:
        el.localName === 'br'
          ? '\n'
          : el.localName === 'tab'
            ? '\t'
            : el.localName === 't'
              ? (el.textContent ?? '')
              : descendants(el, 't')
                  .map((t) => t.textContent ?? '')
                  .join(''),
      style: children(el, 'rPr')[0],
    }))
    .filter((v) => v.text);
  if (values.length && label) values[0].text = label + values[0].text;
  return values;
}
export function paragraphText(p: Element) {
  return parts(p, listLabels([p])[0])
    .map((v) => v.text)
    .join('');
}
export function textRuns(paragraphs: Element[], color: (el: Element) => string | undefined) {
  const runs: Run[] = [];
  const labels = listLabels(paragraphs);
  for (const [index, p] of paragraphs.entries()) {
    if (index) runs.push({ text: '\n' });
    for (const { text, style } of parts(p, labels[index])) {
      const run: Run = { text };
      if (style) {
        for (const [prop, key] of [
          ['bold', 'b'],
          ['italic', 'i'],
        ] as const)
          if (style.hasAttribute(key)) run[prop] = ['true', '1'].includes(style.getAttribute(key)!);
        if (style.hasAttribute('u')) run.underline = style.getAttribute('u') !== 'none';
        if (style.hasAttribute('strike')) run.strike = style.getAttribute('strike') !== 'noStrike';
        const highlight = children(style, 'highlight')[0];
        const bg = highlight && children(highlight, 'srgbClr')[0]?.getAttribute('val');
        if (bg && /^[0-9A-F]{6}$/i.test(bg)) run.highlight = '#' + bg.toLowerCase();
        const spacing = Number(style.getAttribute('spc')) / 100;
        if (spacing && spacing >= -10 && spacing <= 100) run.spacing = spacing;
        const offset = Number(style.getAttribute('baseline')) / 1000;
        if (offset && Math.abs(offset) <= 100) run.baseline = offset;
        const face = children(style, 'latin')[0]?.getAttribute('typeface');
        if (face && /^[-\p{L}\p{N} ._]{1,80}$/u.test(face)) run.face = face;
        const fill = color(style);
        if (fill) run.color = fill;
        const sz = Number(style.getAttribute('sz')) / 75;
        if (sz > 0) run.size = Math.max(8, Math.min(144, sz));
      }
      runs.push(run);
    }
  }
  const styles = new Set(
    runs
      .filter((r) => r.text.trim())
      .map((r) =>
        [
          r.bold,
          r.italic,
          r.color,
          r.size,
          r.face,
          r.underline,
          r.strike,
          r.highlight,
          r.spacing,
          r.baseline,
        ].join('|'),
      ),
  );
  return (styles.size > 1 || runs.some((r) => r.highlight || r.baseline || r.spacing)) &&
    runs.length <= 2048
    ? runs
    : undefined;
}
export function validateRuns(runs?: Run[]) {
  if (runs === undefined) return;
  if (
    !Array.isArray(runs) ||
    runs.length > 2048 ||
    runs.some(
      (r) =>
        !r ||
        typeof r.text !== 'string' ||
        r.text.length > 32767 ||
        (r.face !== undefined &&
          (typeof r.face !== 'string' || !/^[-\p{L}\p{N} ._]{1,80}$/u.test(r.face))) ||
        [r.bold, r.italic, r.underline, r.strike].some(
          (v) => v !== undefined && typeof v !== 'boolean',
        ) ||
        (r.highlight !== undefined &&
          (typeof r.highlight !== 'string' || !/^#[a-f0-9]{6}$/i.test(r.highlight))) ||
        (r.spacing !== undefined &&
          (!Number.isFinite(r.spacing) || r.spacing < -10 || r.spacing > 100)) ||
        (r.baseline !== undefined &&
          (!Number.isFinite(r.baseline) || Math.abs(r.baseline) > 100)) ||
        (r.color !== undefined &&
          (typeof r.color !== 'string' || !/^#[a-f0-9]{6}$/i.test(r.color))) ||
        (r.size !== undefined && (!Number.isFinite(r.size) || r.size < 8 || r.size > 144)),
    )
  )
    throw Error('Invalid presentation text styles.');
}
export function currentRuns(o: { runs?: Run[]; text: string }) {
  return o.runs?.map((r) => r.text).join('') === o.text ? o.runs : undefined;
}

export function listText(paragraphs: Element[]) {
  const labels = listLabels(paragraphs);
  return paragraphs
    .map((p, i) =>
      parts(p, labels[i])
        .map((x) => x.text)
        .join(''),
    )
    .join('\n');
}
