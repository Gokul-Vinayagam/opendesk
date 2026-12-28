import { layoutXml } from './desk/excel';
import { DOMParser } from '@xmldom/xmldom';
import { rangeOf, type Book, type Rule, type Sheet, type Condition } from './model';
import { escapeXml as escape } from '../converter/xml';

const operators = { greater: 'greaterThan', less: 'lessThan', equal: 'equal' };
function xmlLiteral(value: string) {
  return escape('"' + value.replaceAll('"', '""') + '"');
}
function literal(xml: string) {
  return /^"(?:[^"]|"")*"$/.test(xml) ? xml.slice(1, -1).replaceAll('""', '"') : undefined;
}
function numeric(value: string) {
  return /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(value) && Number.isFinite(Number(value));
}
function validation(r: Rule) {
  rangeOf(r.range);
  let a: string,
    b = '',
    op = 'between';
  if (r.kind === 'list') {
    const text = r.values?.join(',') ?? '';
    if (
      !text ||
      text.length > 255 ||
      r.values?.some(
        (v) => !v || v.includes(',') || Array.from(v).some((c) => c.charCodeAt(0) < 32),
      )
    )
      throw new Error(
        'Excel lists need nonempty choices without commas or line breaks, up to 255 characters together. Shorten the list or save a native copy.',
      );
    a = xmlLiteral(text);
  } else if (r.kind === 'date') {
    a = '1';
    b = '2958465';
  } else {
    if (r.min === undefined && r.max === undefined)
      throw new Error('Set a numeric bound before exporting.');
    a = String(r.min ?? r.max);
    if (r.min === undefined) op = 'lessThanOrEqual';
    else if (r.max === undefined) op = 'greaterThanOrEqual';
    else b = String(r.max);
  }
  const type = r.kind === 'number' ? (r.whole ? 'whole' : 'decimal') : r.kind;
  return (
    '<dataValidation type="' +
    type +
    '" sqref="' +
    escape(r.range) +
    '" allowBlank="1" showErrorMessage="1" errorTitle="Invalid value" error="Check the cell validation rule"' +
    (type === 'list' ? '' : ' operator="' + op + '"') +
    '><formula1>' +
    a +
    '</formula1>' +
    (b ? '<formula2>' + b + '</formula2>' : '') +
    '</dataValidation>'
  );
}
export function appendRules(xml: string, sheet: Sheet, colors: Map<string, number>) {
  const conditions = sheet.conditions
    .map((rule, i) => {
      rangeOf(rule.range);
      if (!/^#[\da-f]{6}$/i.test(rule.color) || !Object.hasOwn(operators, rule.operator))
        throw new Error('Invalid conditional formatting.');
      if (!colors.has(rule.color)) colors.set(rule.color, colors.size);
      const number = numeric(rule.value);
      if (!number && rule.operator !== 'equal')
        throw new Error('Enter a numeric threshold for greater than or less than.');
      const formula = number ? rule.value : xmlLiteral(rule.value);
      return (
        '<conditionalFormatting sqref="' +
        escape(rule.range) +
        '"><cfRule type="cellIs" dxfId="' +
        colors.get(rule.color) +
        '" priority="' +
        (i + 1) +
        '" operator="' +
        operators[rule.operator] +
        '"><formula>' +
        formula +
        '</formula></cfRule></conditionalFormatting>'
      );
    })
    .join('');
  const validations = sheet.rules.length
    ? '<dataValidations count="' +
      sheet.rules.length +
      '">' +
      sheet.rules.map(validation).join('') +
      '</dataValidations>'
    : '';
  const after =
    /<(?:hyperlinks|printOptions|pageMargins|pageSetup|headerFooter|rowBreaks|colBreaks|ignoredErrors|drawing|legacyDrawing|tableParts|extLst)\b|<\/worksheet>/;
  return xml
    .replace(after, (tag) => conditions + validations + tag)
    .replace(
      /<(?:ignoredErrors|drawing|legacyDrawing|tableParts|extLst)\b|<\/worksheet>/,
      (tag) => layoutXml(sheet) + tag,
    );
}
export function differentialStyles(colors: Map<string, number>) {
  return (
    '<dxfs count="' +
    colors.size +
    '">' +
    Array.from(
      colors.keys(),
      (color) =>
        '<dxf><fill><patternFill><bgColor rgb="FF' +
        color.slice(1) +
        '"/></patternFill></fill></dxf>',
    ).join('') +
    '</dxfs>'
  );
}

// Parse only bounded formatting fragments. Sheet data stays with the spreadsheet reader.
function elements(root: Document | Element, tag: string) {
  return Array.from(root.getElementsByTagNameNS('*', tag));
}
function parse(text: string) {
  if (text.length > 2000000 || /<!DOCTYPE|<!ENTITY/i.test(text))
    throw new Error('Unsafe or oversized formatting XML.');
  const reject = () => {
    throw new Error('Malformed worksheet formatting.');
  };
  return new DOMParser({
    errorHandler: { error: reject, fatalError: reject, warning: reject },
  }).parseFromString('<root>' + text + '</root>', 'application/xml');
}
export function readColors(xml: string) {
  const fragment = xml.match(/<(?:\w+:)?dxfs\b[^>]*>[\s\S]*?<\/(?:\w+:)?dxfs>/)?.[0];
  if (!fragment) return [];
  return elements(parse(fragment), 'dxf').map((d) => {
    const fill = elements(d, 'patternFill')[0];
    if (!fill) return;
    const rgb = (elements(fill, 'bgColor')[0] ?? elements(fill, 'fgColor')[0])?.getAttribute('rgb');
    return rgb && /^(?:[a-f\d]{2})?[a-f\d]{6}$/i.test(rgb) ? '#' + rgb.slice(-6) : undefined;
  });
}
function readValidation(el: Element, range: string): Rule | undefined {
  const kind = el.getAttribute('type'),
    op = el.getAttribute('operator') || 'between';
  const a = elements(el, 'formula1')[0]?.textContent?.trim() ?? '';
  const b = elements(el, 'formula2')[0]?.textContent?.trim() ?? '';
  if (kind === 'list') {
    const text = literal(a),
      values = text?.split(',');
    if (text && text.length <= 255 && values && values.length <= 100 && values.every(Boolean))
      return { kind, range, values };
  }
  if (kind === 'date' && op === 'between' && a === '1' && b === '2958465') return { range, kind };
  if ((kind !== 'decimal' && kind !== 'whole') || !numeric(a)) return;
  const rule: Rule = { kind: 'number', range, ...(kind === 'whole' ? { whole: true } : {}) };
  if (op === 'between' && numeric(b) && Number(a) <= Number(b))
    return { ...rule, min: Number(a), max: Number(b) };
  if (op === 'greaterThanOrEqual') return { ...rule, min: Number(a) };
  if (op === 'lessThanOrEqual') return { ...rule, max: Number(a) };
}
function refs(el: Element) {
  const refs = (el.getAttribute('sqref') ?? '')
    .replaceAll('$', '')
    .trim()
    .toUpperCase()
    .split(/\s+/);
  if (refs.length > 500) throw new Error('Too many validation areas.');
  for (const ref of refs) rangeOf(ref);
  return refs;
}
export function readRules(xml: string, sheet: Sheet, colors: (string | undefined)[], book: Book) {
  const warn = (note: string) => {
    const warnings = (book.importWarnings ??= []);
    if (!warnings.includes(note)) warnings.push(note);
  };
  const part = xml.slice(xml.lastIndexOf('</sheetData>') + 1);
  if (part.length > 2_000_000 && /(?:dataValidations|conditionalFormatting)\b/.test(part))
    throw new Error('Oversized worksheet rules and metadata.');
  const fragment =
    part
      .match(/<(?:\w+:)?(dataValidations|conditionalFormatting)\b[^>]*>[\s\S]*?<\/(?:\w+:)?\1>/g)
      ?.join('') ?? '';
  const setup = part.match(/<(?:\w+:)?pageSetup\b[^>]*>/)?.[0];
  sheet.landscape = !!setup && /\borientation=["']landscape["']/.test(setup);
  if (!fragment) return;
  const doc = parse(fragment);
  const unsupported =
    'Some validation or conditional rules could not be reproduced. Check the original workbook before relying on these controls.';
  for (const el of elements(doc, 'dataValidation')) {
    try {
      for (const range of refs(el)) {
        const rule = readValidation(el, range);
        if (rule && sheet.rules.length < 500) sheet.rules.push(rule);
        else warn(unsupported);
      }
    } catch {
      warn(unsupported);
    }
  }
  const rules: { priority: number; condition: Condition }[] = [];
  for (const group of elements(doc, 'conditionalFormatting')) {
    try {
      const ranges = refs(group);
      for (const rule of elements(group, 'cfRule')) {
        const operator = (Object.keys(operators) as Condition['operator'][]).find(
          (key) => operators[key] === rule.getAttribute('operator'),
        );
        const formula = elements(rule, 'formula')[0]?.textContent?.trim() ?? '';
        const value = numeric(formula)
          ? formula
          : operator === 'equal'
            ? literal(formula)
            : undefined;
        const color = rule.hasAttribute('dxfId')
          ? colors[Number(rule.getAttribute('dxfId'))]
          : undefined;
        if (
          rule.getAttribute('type') !== 'cellIs' ||
          !operator ||
          value === undefined ||
          !color ||
          rules.length + ranges.length > 500
        ) {
          warn(unsupported);
          continue;
        }
        for (const range of ranges)
          rules.push({
            priority: Number(rule.getAttribute('priority')),
            condition: { operator, value, color, range },
          });
      }
    } catch {
      warn(unsupported);
    }
  }
  sheet.conditions = rules.sort((a, b) => a.priority - b.priority).map((r) => r.condition);
}
